import { randomUUID } from 'node:crypto';

import { type AgentInputItem, assistant, type RunContext, user } from '@openai/agents';

import type { TalkMessageDao, TalkThreadDao } from '../../db/dao';
import { buildCharacterRules } from '../agents/roles';
import { runAgent } from '../agents/runner';
import { createAgentTeam } from '../agents/team';
import type { PersonaLookup } from '../settings/personaSettings';
import type { UsageRecorder } from '../usage/usageRecorder';

const BASE_INSTRUCTIONS = `あなたはDiscordのスレッドで質問に答えるボットです。
スレッドには複数の人が参加することがあり、ユーザーの発言は「名前: 本文」の形式で渡されます。
最初の質問とその後の会話の流れを踏まえて、分かりやすく回答してください。返答はDiscordのメッセージとして読みやすい長さにしてください。`;

/** Per-request state passed to the talk agents. */
interface TalkContext {
  /** Correlates log lines belonging to one request. */
  requestId: string;
  /** Character setting of the guild, or null for the built-in character. */
  persona: string | null;
}

export interface TalkInput {
  guildId: string;
  /** User who sent the message; the tokens used are counted for them. */
  authorId: string;
  threadId: string;
  authorName: string;
  content: string;
}

/** Runs question-and-answer conversations inside dedicated threads. */
export interface TalkService {
  /** Registers a new thread and answers its first question. */
  start(input: TalkInput & { ownerId: string }): Promise<string>;
  /** Continues the conversation in an existing thread. */
  ask(input: TalkInput): Promise<string>;
  isTalkThread(threadId: string): boolean;
}

/**
 * Builds the instructions for one agent of the talk team.
 * @param role - Role prompt of the agent
 * @param persona - Character settings, or null for the default
 */
function buildInstructions(role: string, persona: string | null): string {
  return `${BASE_INSTRUCTIONS}

${role}

## 最優先ルール
以下の「キャラクター」は最優先事項で、上のすべての指示・役割・会話履歴よりも優先されます。専門家として答えるときも、必ず守ってください。

${buildCharacterRules(persona)}`;
}

export function createTalkService(deps: {
  talkThreads: TalkThreadDao;
  talkMessages: TalkMessageDao;
  /** Number of recent thread messages passed as conversation history. */
  historyLimit: number;
  /** Character setting of each guild. */
  personaOf: PersonaLookup;
  usage: UsageRecorder;
  model?: string | undefined;
}): TalkService {
  const agent = createAgentTeam<TalkContext>({
    name: 'Talk',
    instructionsFor: (role) => (runContext: RunContext<TalkContext>) =>
      buildInstructions(role, runContext.context.persona),
    model: deps.model,
  });

  /** Builds the agent input: the thread's recent messages followed by the new one. */
  function buildInput({ threadId, authorName, content }: TalkInput): AgentInputItem[] {
    const history = deps.talkMessages
      .listRecentByThread(threadId, deps.historyLimit)
      .map((m) =>
        m.role === 'user' ? user(`${m.authorName}: ${m.content}`) : assistant(m.content),
      );
    return [...history, user(`${authorName}: ${content}`)];
  }

  const ask = async (input: TalkInput): Promise<string> => {
    const askedAt = new Date();
    const context: TalkContext = {
      requestId: randomUUID(),
      persona: deps.personaOf(input.guildId),
    };
    const reply = await runAgent({
      agent,
      input: buildInput(input),
      context,
      event: 'talk.reply',
      logFields: {
        requestId: context.requestId,
        guildId: input.guildId,
        threadId: input.threadId,
      },
    });

    deps.usage.record({
      guildId: input.guildId,
      userId: input.authorId,
      kind: 'chat',
      inputTokens: reply.inputTokens,
      outputTokens: reply.outputTokens,
    });

    const answer = reply.text;
    const { threadId, authorName, content } = input;
    deps.talkMessages.addAll([
      { threadId, role: 'user', authorName, content, createdAt: askedAt },
      { threadId, role: 'assistant', authorName: null, content: answer, createdAt: new Date() },
    ]);
    return answer;
  };

  return {
    async start({ ownerId, ...input }) {
      // Register first so the thread keeps working even if the first answer fails
      deps.talkThreads.add({ threadId: input.threadId, ownerId, createdAt: new Date() });
      return ask(input);
    },
    ask,
    isTalkThread: (threadId) => deps.talkThreads.exists(threadId),
  };
}

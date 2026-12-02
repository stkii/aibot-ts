import { randomUUID } from 'node:crypto';

import { type AgentInputItem, user } from '@openai/agents';

import type { ChatMessageDao } from '../../db/dao';
import { runAgent } from '../agents/runner';
import type { MemoryStore } from '../memory/memoryStore';
import type { PersonaLookup } from '../settings/personaSettings';
import type { UsageRecorder } from '../usage/usageRecorder';
import { createChatAgent } from './chatAgent';
import type { ChatContext } from './chatContext';
import { formatUserMessage } from './chatPrompts';

export interface ChatInput {
  guildId: string;
  userId: string;
  userName: string;
  botName: string;
  content: string;
}

/** Replies to mentions while remembering what each user said recently. */
export interface ChatService {
  reply(input: ChatInput): Promise<string>;
}

export interface ChatServiceDeps {
  chatMessages: ChatMessageDao;
  memories: MemoryStore;
  /** Number of the user's past messages passed as conversation history. */
  historyLimit: number;
  /** Maximum number of related memories put into the instructions up front. */
  recallLimit: number;
  /** Character setting of each guild. */
  personaOf: PersonaLookup;
  usage: UsageRecorder;
  model?: string | undefined;
}

export function createChatService(deps: ChatServiceDeps): ChatService {
  const agent = createChatAgent({ memories: deps.memories, model: deps.model });

  /** Builds the request context, recalling the memories related to the message. */
  async function buildContext(input: ChatInput): Promise<ChatContext> {
    return {
      requestId: randomUUID(),
      botName: input.botName,
      persona: deps.personaOf(input.guildId),
      guildId: input.guildId,
      userId: input.userId,
      userName: input.userName,
      recalled: await deps.memories.recall(
        input.guildId,
        input.userId,
        input.content,
        deps.recallLimit,
      ),
    };
  }

  /** Builds the agent input: the user's past messages followed by the new one. */
  function buildInput(input: ChatInput, sentAt: Date): AgentInputItem[] {
    const history = deps.chatMessages
      .listRecentByUser(input.userId, deps.historyLimit)
      .map((m) => user(formatUserMessage(input.userName, input.userId, m.createdAt, m.content)));
    return [
      ...history,
      user(formatUserMessage(input.userName, input.userId, sentAt, input.content)),
    ];
  }

  return {
    async reply(input) {
      const sentAt = new Date();
      const context = await buildContext(input);
      const reply = await runAgent({
        agent,
        input: buildInput(input, sentAt),
        context,
        event: 'chat.reply',
        logFields: {
          requestId: context.requestId,
          guildId: input.guildId,
          userId: input.userId,
          recalled: context.recalled.length,
        },
        debugFields: {
          content: input.content,
          recalled: context.recalled.map((m) => ({ id: m.id, score: m.score, content: m.content })),
        },
      });
      deps.usage.record({
        guildId: input.guildId,
        userId: input.userId,
        kind: 'chat',
        inputTokens: reply.inputTokens,
        outputTokens: reply.outputTokens,
      });
      // Saved only after a successful reply so a failed message isn't remembered
      deps.chatMessages.add({ userId: input.userId, content: input.content, createdAt: sentAt });
      return reply.text;
    },
  };
}

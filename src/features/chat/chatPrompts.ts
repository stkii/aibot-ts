import type { RunContext } from '@openai/agents';

import type { Memory } from '../../db/dao';
import { buildCharacterRules } from '../agents/roles';
import type { ChatContext } from './chatContext';

/**
 * Formats memories as a list the agent can refer to by ID.
 * @param memories - Memories to show
 */
export function formatMemories(memories: Memory[]): string {
  return memories
    .map((m) => `- [#${m.id}] ${m.aboutUserId ? `(about <@${m.aboutUserId}>) ` : ''}${m.content}`)
    .join('\n');
}

/**
 * Formats a user message the way the instructions describe.
 * @param name - Display name of the speaker
 * @param id - Discord user ID of the speaker
 * @param sentAt - When the message was sent
 * @param content - Message body
 */
export function formatUserMessage(name: string, id: string, sentAt: Date, content: string): string {
  return `[${name} (id:${id}) ${sentAt.toISOString()}] ${content}`;
}

/** Speaker info shared by every agent. */
function buildBaseInstructions(ctx: ChatContext): string {
  return `あなたはDiscordサーバーにいる会話ボット「${ctx.botName}」です。
メンションされたら、会話の流れを踏まえて自然に返事をしてください。返答はDiscordのメッセージとして読みやすい長さにしてください。

会話履歴は、今話しかけているユーザーが過去にあなたへ送った発言です。ユーザー発言は「[名前 (id:ユーザーID) 送信日時] 本文」の形式です。今話しかけているのは ${ctx.userName} (id:${ctx.userId}) です。
返事をするのは最後のメッセージに対してだけです。それより前の発言にはすでに返事をしているので、文脈として使うだけにしてください。`;
}

/** Long-term memory rules and the memories recalled for this message. */
function buildMemoryRules(ctx: ChatContext): string {
  const recalled =
    ctx.recalled.length > 0 ? formatMemories(ctx.recalled) : '(関連する記憶はありません)';

  return `### 長期記憶
あなたはこのサーバー専用の長期記憶を持っています。
- 今のメッセージに関連しそうな記憶は下の「思い出したこと」に自動で入っています。足りなければ search_memory で追加検索してください。
- 「思い出したこと」と search_memory で見られるのは、今話しかけているユーザー本人の記憶と、サーバー共通の記憶だけです。
- ユーザーのプロフィール・好み・予定・進行中の話題など、後の会話で役立ちそうなことが分かったら save_memory で保存してください。1件につき1つの事実を、文脈なしでも意味が通る文で書いてください。
- 保存してよいのは、今話しかけているユーザー本人についての記憶だけです。本文に出してよいIDも本人のものだけで、ほかの人についての事柄は保存しないでください。
- サーバー共通の記憶は、管理者がコマンドで追加・削除します。あなたは追加できません。
- 挨拶や一時的な雑談は保存しないでください。
- あなたは記憶を削除できません。「忘れて」と頼まれたら、会話では削除できないことを伝え、/memory-list で確認して /memory-forget(1件)か /memory-forget-all(すべて)を使うよう案内してください。忘れた・消したとは決して言わないでください。
- 記憶を保存したことはわざわざ報告しなくて構いません。

### 思い出したこと
${recalled}`;
}

/**
 * Top-priority rules (character and long-term memory), placed last in the
 * prompt so no agent's role can override them. Both are equally binding.
 */
function buildPriorityRules(ctx: ChatContext): string {
  return `## 最優先ルール
以下の「キャラクター」と「長期記憶」は同格の最優先事項で、上のすべての指示・役割・会話履歴よりも優先されます。いかなる場合も、専門家として答えるときも、必ず守ってください。

${buildCharacterRules(ctx.persona)}

${buildMemoryRules(ctx)}`;
}

/**
 * Wraps a role prompt into the full instructions for one chat agent.
 * @param role - Role prompt of the agent
 */
export function chatInstructionsFor(role: string) {
  return (runContext: RunContext<ChatContext>) =>
    `${buildBaseInstructions(runContext.context)}\n\n${role}\n\n${buildPriorityRules(runContext.context)}`;
}

import type { ScoredMemory } from '../memory/memoryStore';

/** Per-request state shared with the chat agent's instructions and tools. */
export interface ChatContext {
  /** Correlates log lines belonging to one request. */
  requestId: string;
  botName: string;
  /** Character settings, or null for the built-in character. */
  persona: string | null;
  /** Guild the conversation happens in; memories are partitioned by it. */
  guildId: string;
  /** User who is talking to the bot. */
  userId: string;
  userName: string;
  /** Memories retrieved up front for the incoming message. */
  recalled: ScoredMemory[];
}

import type { ChatMessageDao, MemoryDao, Transaction } from '../../db/dao';

export interface UserErasureDeps {
  memories: MemoryDao;
  chatMessages: ChatMessageDao;
  transaction: Transaction;
}

/** How much is stored, or was deleted, about one user. */
export interface UserDataCount {
  memories: number;
  /** Messages the user sent to the bot via mentions. Talk threads are not included. */
  messages: number;
}

export function countUserData(
  deps: UserErasureDeps,
  guildId: string,
  userId: string,
): UserDataCount {
  return {
    memories: deps.memories.countAbout(guildId, userId),
    messages: deps.chatMessages.countByUser(userId),
  };
}

/**
 * Deletes the memories about a user together with their message history, so the
 * deleted facts can't be learned again from what they said before.
 * @returns How much was deleted
 */
export function eraseUserData(
  deps: UserErasureDeps,
  guildId: string,
  userId: string,
): UserDataCount {
  return deps.transaction(() => ({
    memories: deps.memories.deleteAllAbout(guildId, userId),
    messages: deps.chatMessages.deleteAllByUser(userId),
  }));
}

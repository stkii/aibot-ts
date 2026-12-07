import type { Memory, MemoryDao, MemoryGuildPage } from '../../db/dao';
import type { MemoryStore } from './memoryStore';

/**
 * Lets server administrators see and delete every memory in the guild,
 * including the shared ones and those about any user, and add shared ones.
 */
export interface GuildMemories {
  /** @returns How many memories the guild has, or how many are about one user when given */
  count(guildId: string, aboutUserId?: string): number;
  /** @returns One page of the guild's memories, most recently updated first */
  list(guildId: string, page: MemoryGuildPage): Memory[];
  /**
   * Adds a shared memory. A near-duplicate shared memory is overwritten instead.
   * @returns The memory's ID and whether an existing one was overwritten
   */
  addShared(
    guildId: string,
    content: string,
    addedBy: string,
  ): Promise<{ id: number; updated: boolean }>;
  /** @returns Whether the memory was deleted */
  forget(guildId: string, id: number): boolean;
  /** @returns How many memories about the user were deleted */
  forgetAllAbout(guildId: string, userId: string): number;
}

export function createGuildMemories(deps: {
  memories: MemoryDao;
  store: MemoryStore;
}): GuildMemories {
  return {
    count: (guildId, aboutUserId) => deps.memories.countInGuild(guildId, aboutUserId),
    list: (guildId, page) => deps.memories.pageInGuild(guildId, page),
    addShared: (guildId, content, addedBy) =>
      deps.store.remember({ guildId, aboutUserId: null, content, savedBy: addedBy }),
    forget: (guildId, id) => deps.memories.deleteInGuild(guildId, id),
    forgetAllAbout: (guildId, userId) => deps.memories.deleteAllAbout(guildId, userId),
  };
}

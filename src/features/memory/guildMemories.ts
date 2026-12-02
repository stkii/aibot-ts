import type { Memory, MemoryDao, MemoryGuildPage } from '../../db/dao';

/**
 * Lets server administrators see and delete every memory in the guild,
 * including the shared ones and those about any user.
 */
export interface GuildMemories {
  /** @returns How many memories the guild has, or how many are about one user when given */
  count(guildId: string, aboutUserId?: string): number;
  /** @returns One page of the guild's memories, most recently updated first */
  list(guildId: string, page: MemoryGuildPage): Memory[];
  /** @returns Whether the memory was deleted */
  forget(guildId: string, id: number): boolean;
  /** @returns How many memories about the user were deleted */
  forgetAllAbout(guildId: string, userId: string): number;
}

export function createGuildMemories(deps: { memories: MemoryDao }): GuildMemories {
  return {
    count: (guildId, aboutUserId) => deps.memories.countInGuild(guildId, aboutUserId),
    list: (guildId, page) => deps.memories.pageInGuild(guildId, page),
    forget: (guildId, id) => deps.memories.deleteInGuild(guildId, id),
    forgetAllAbout: (guildId, userId) => deps.memories.deleteAllAbout(guildId, userId),
  };
}

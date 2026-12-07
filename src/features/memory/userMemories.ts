import type { Memory, MemoryPage } from '../../db/dao';
import {
  countUserData,
  eraseUserData,
  type UserDataCount,
  type UserErasureDeps,
} from './userErasure';

/**
 * Lets users see and delete the memories about themselves.
 * Shared memories are neither listed nor deleted here.
 */
export interface UserMemories {
  /** @returns How many memories are about the user */
  count(guildId: string, userId: string): number;
  /** @returns One page of memories about the user, most recently updated first */
  list(guildId: string, userId: string, page: MemoryPage): Memory[];
  /** @returns Whether a memory about the user was deleted */
  forget(guildId: string, userId: string, id: number): boolean;
  /** @returns What `forgetAll` would delete */
  countAll(guildId: string, userId: string): UserDataCount;
  /** @returns How many memories about the user and messages from them were deleted */
  forgetAll(guildId: string, userId: string): UserDataCount;
}

export function createUserMemories(deps: UserErasureDeps): UserMemories {
  return {
    count: (guildId, userId) => deps.memories.countAbout(guildId, userId),
    list: (guildId, userId, page) => deps.memories.pageAbout(guildId, userId, page),
    forget: (guildId, userId, id) => deps.memories.deleteAbout(guildId, userId, id),
    countAll: (guildId, userId) => countUserData(deps, guildId, userId),
    forgetAll: (guildId, userId) => eraseUserData(deps, guildId, userId),
  };
}

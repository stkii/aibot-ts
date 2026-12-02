import type { DatabaseSync } from 'node:sqlite';

import { type ChannelSettingDao, SqliteChannelSettingDao } from './channelSettingDao';
import { type ChatMessageDao, SqliteChatMessageDao } from './chatMessageDao';
import { type GuildSettingsDao, SqliteGuildSettingsDao } from './guildSettingsDao';
import { type MemoryDao, SqliteMemoryDao } from './memoryDao';
import { SqliteTalkMessageDao, type TalkMessageDao } from './talkMessageDao';
import { SqliteTalkThreadDao, type TalkThreadDao } from './talkThreadDao';
import { SqliteUsageDao, type UsageDao } from './usageDao';

export type { ChannelSetting, ChannelSettingDao } from './channelSettingDao';
export type { ChatMessage, ChatMessageDao } from './chatMessageDao';
export type { GuildSettingsDao } from './guildSettingsDao';
export type {
  Memory,
  MemoryDao,
  MemoryEmbedding,
  MemoryGuildPage,
  MemoryPage,
  MemoryUpdate,
  NewMemory,
} from './memoryDao';
export type { TalkMessage, TalkMessageDao, TalkRole } from './talkMessageDao';
export type { TalkThread, TalkThreadDao } from './talkThreadDao';
export type {
  UsageBucket,
  UsageDao,
  UsageKind,
  UsageRecord,
  UsageTotal,
  UserUsage,
} from './usageDao';

export interface Daos {
  chatMessages: ChatMessageDao;
  memories: MemoryDao;
  talkThreads: TalkThreadDao;
  talkMessages: TalkMessageDao;
  guildSettings: GuildSettingsDao;
  channelSettings: ChannelSettingDao;
  usage: UsageDao;
}

/**
 * Creates the SQLite-backed DAOs that share one connection.
 * @param db - Open database connection
 * @returns Every DAO the features depend on
 */
export function createDaos(db: DatabaseSync): Daos {
  return {
    chatMessages: new SqliteChatMessageDao(db),
    memories: new SqliteMemoryDao(db),
    talkThreads: new SqliteTalkThreadDao(db),
    talkMessages: new SqliteTalkMessageDao(db),
    guildSettings: new SqliteGuildSettingsDao(db),
    channelSettings: new SqliteChannelSettingDao(db),
    usage: new SqliteUsageDao(db),
  };
}

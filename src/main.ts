import { setDefaultOpenAIKey } from '@openai/agents';

import { loadBotConfig } from './config';
import { createDaos } from './db/dao';
import { openDatabase } from './db/schema';
import { disposeClient, getClient } from './discord/client';
import { createCommands } from './discord/commands';
import { registerEvents } from './discord/events';
import { createOpenAiEmbedder } from './embedder';
import { createChatService } from './features/chat/chatService';
import { refreshStaleEmbeddings } from './features/memory/embeddingRefresh';
import { createGuildMemories } from './features/memory/guildMemories';
import { createMemoryStore } from './features/memory/memoryStore';
import { createUserMemories } from './features/memory/userMemories';
import { createChannelSettings } from './features/settings/channelSettings';
import { createPersonaSettings } from './features/settings/personaSettings';
import { createTalkService } from './features/talk/talkService';
import { createUsageRecorder } from './features/usage/usageRecorder';
import { createUsageReports } from './features/usage/usageReports';
import { logger } from './logger';

const config = loadBotConfig();
const db = openDatabase(config.dbPath);
const daos = createDaos(db);
setDefaultOpenAIKey(config.openaiApiKey);
const usage = createUsageRecorder({ usage: daos.usage });
const embedder = createOpenAiEmbedder({
  apiKey: config.openaiApiKey,
  model: config.embeddingModel,
});
const memories = createMemoryStore({ memories: daos.memories, embedder, usage });

// Memories saved before embeddings existed, or with another model, can't be recalled until this runs
try {
  const refreshed = await refreshStaleEmbeddings({ memories: daos.memories, embedder, usage });
  if (refreshed > 0) logger.info('memory.embeddings_refreshed', { count: refreshed });
} catch (error) {
  logger.error('memory.embeddings_refresh_failed', { error });
}

const persona = createPersonaSettings({ guildSettings: daos.guildSettings });
const channels = createChannelSettings({
  guildSettings: daos.guildSettings,
  channelSettings: daos.channelSettings,
  transaction: daos.transaction,
});

const chat = createChatService({
  chatMessages: daos.chatMessages,
  memories,
  historyLimit: config.chatHistoryLimit,
  recallLimit: config.memoryRecallLimit,
  personaOf: persona.get,
  usage,
  model: config.chatModel,
});
const talk = createTalkService({
  talkThreads: daos.talkThreads,
  talkMessages: daos.talkMessages,
  historyLimit: config.talkHistoryLimit,
  personaOf: persona.get,
  usage,
  model: config.chatModel,
});

const erasure = {
  memories: daos.memories,
  chatMessages: daos.chatMessages,
  transaction: daos.transaction,
};
const userMemories = createUserMemories(erasure);
const guildMemories = createGuildMemories({ ...erasure, store: memories });

const client = await getClient();
for (const command of createCommands({
  talk,
  userMemories,
  guildMemories,
  persona,
  channels,
  usageReports: createUsageReports({ usage: daos.usage }),
})) {
  client.commands.set(command.data.name, command);
}
registerEvents(client, {
  guildId: config.discord.guildId,
  commands: client.commands,
  chat,
  talk,
  channels,
});

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('process.shutdown', { signal });
  await disposeClient();
  db.close();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

await client.login(config.discord.token);

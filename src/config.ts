/**
 * Reads a required environment variable or throws if it is missing.
 * @param name - Environment variable name
 * @returns The variable's value
 */
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

/**
 * Reads the Discord server ID the bot is restricted to.
 * @returns A validated server ID
 */
function requiredGuildId(): string {
  const value = required('DISCORD_GUILD_ID');
  if (!/^\d{17,20}$/.test(value)) {
    throw new Error('DISCORD_GUILD_ID must be a Discord server ID (17-20 digits)');
  }
  return value;
}

/**
 * Reads an optional positive integer environment variable.
 * @param name - Environment variable name
 * @param fallback - Value used when the variable is unset
 * @returns The parsed integer
 */
function positiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
}

export interface DiscordConfig {
  token: string;
  /** The only server the bot works in. It ignores and leaves every other server. */
  guildId: string;
}

export interface BotConfig {
  discord: DiscordConfig;
  openaiApiKey: string;
  /** Chat model. Falls back to the Agents SDK default when unset. */
  chatModel: string | undefined;
  dbPath: string;
  /** Number of a user's recent messages passed as conversation history when mentioned. */
  chatHistoryLimit: number;
  /** Embedding model used for long-term memory search. */
  embeddingModel: string;
  /** Maximum number of related long-term memories put into the prompt up front. */
  memoryRecallLimit: number;
  /** Number of recent thread messages passed to the model in a talk thread. */
  talkHistoryLimit: number;
}

/**
 * Reads only what is needed to talk to Discord, e.g. for registering commands.
 * @throws When a required variable is missing or invalid
 */
export function loadDiscordConfig(): DiscordConfig {
  return { token: required('DISCORD_TOKEN'), guildId: requiredGuildId() };
}

/**
 * Reads everything the bot needs to run.
 * @throws When a required variable is missing or invalid
 */
export function loadBotConfig(): BotConfig {
  return {
    discord: loadDiscordConfig(),
    openaiApiKey: required('OPENAI_API_KEY'),
    chatModel: process.env.OPENAI_MODEL || undefined,
    dbPath: process.env.DB_PATH ?? './data/bot.db',
    chatHistoryLimit: positiveInt('CHAT_HISTORY_LIMIT', 20),
    embeddingModel: process.env.EMBEDDING_MODEL || 'text-embedding-3-small',
    memoryRecallLimit: positiveInt('MEMORY_RECALL_LIMIT', 20),
    talkHistoryLimit: positiveInt('TALK_HISTORY_LIMIT', 50),
  };
}

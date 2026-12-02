import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/* Discord IDs are stored as TEXT because they exceed the safe integer range. */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS chat_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT    NOT NULL,
  content    TEXT    NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chat_messages_user ON chat_messages (user_id, id);

CREATE TABLE IF NOT EXISTS talk_threads (
  thread_id  TEXT    PRIMARY KEY,
  owner_id   TEXT    NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS talk_messages (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id   TEXT    NOT NULL REFERENCES talk_threads (thread_id) ON DELETE CASCADE,
  role        TEXT    NOT NULL CHECK (role IN ('user', 'assistant')),
  author_name TEXT,
  content     TEXT    NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_talk_messages_thread ON talk_messages (thread_id, id);

-- Long-term memories. user_id is the user the memory is about; NULL means shared by the whole guild.
-- embedding is a Float32Array; it is NULL until computed with embedding_model.
CREATE TABLE IF NOT EXISTS memories (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id        TEXT    NOT NULL,
  user_id         TEXT,
  content         TEXT    NOT NULL,
  embedding       BLOB,
  embedding_model TEXT,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_memories_owner ON memories (guild_id, user_id, updated_at);

-- Per-guild settings. NULL means "use the default".
CREATE TABLE IF NOT EXISTS guild_settings (
  guild_id         TEXT    PRIMARY KEY,
  persona          TEXT,
  channels_default INTEGER CHECK (channels_default IN (0, 1))
);

-- Channels where mentions are explicitly enabled or disabled.
CREATE TABLE IF NOT EXISTS channel_settings (
  guild_id   TEXT    NOT NULL,
  channel_id TEXT    NOT NULL,
  enabled    INTEGER NOT NULL CHECK (enabled IN (0, 1)),
  PRIMARY KEY (guild_id, channel_id)
);

-- One row per model or embeddings API call. user_id is NULL for work no user asked for.
CREATE TABLE IF NOT EXISTS usage_events (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id      TEXT    NOT NULL,
  user_id       TEXT,
  kind          TEXT    NOT NULL CHECK (kind IN ('chat', 'embedding')),
  input_tokens  INTEGER NOT NULL,
  output_tokens INTEGER NOT NULL,
  created_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_usage_events_guild ON usage_events (guild_id, created_at);
`;

/**
 * Adds columns introduced after a table was first created.
 * @param db - Database connection
 */
function migrate(db: DatabaseSync): void {
  const columns = db.prepare('PRAGMA table_info(memories)').all() as unknown as { name: string }[];
  const names = new Set(columns.map((c) => c.name));
  // Memories saved before embeddings existed get one computed the next time they are read
  if (!names.has('embedding')) db.exec('ALTER TABLE memories ADD COLUMN embedding BLOB');
  if (!names.has('embedding_model'))
    db.exec('ALTER TABLE memories ADD COLUMN embedding_model TEXT');
}

/**
 * Opens the SQLite database and creates the tables if they don't exist yet.
 * @param dbPath - Path to the database file
 * @returns An open database connection
 */
export function openDatabase(dbPath: string): DatabaseSync {
  fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

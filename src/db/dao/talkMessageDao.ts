import type { DatabaseSync, StatementSync } from 'node:sqlite';

import { transaction } from './transaction';

export type TalkRole = 'user' | 'assistant';

export interface TalkMessage {
  threadId: string;
  role: TalkRole;
  /** Display name of the speaker; null for the bot. */
  authorName: string | null;
  content: string;
  createdAt: Date;
}

/** Stores the conversation inside each talk thread. */
export interface TalkMessageDao {
  /** @returns The thread's latest messages, oldest first */
  listRecentByThread(threadId: string, limit: number): TalkMessage[];
  /** Saves all messages atomically, in order. */
  addAll(messages: TalkMessage[]): void;
}

interface TalkMessageRow {
  thread_id: string;
  role: TalkRole;
  author_name: string | null;
  content: string;
  created_at: number;
}

export class SqliteTalkMessageDao implements TalkMessageDao {
  readonly #db: DatabaseSync;
  readonly #selectRecent: StatementSync;
  readonly #insert: StatementSync;

  constructor(db: DatabaseSync) {
    this.#db = db;
    this.#selectRecent = db.prepare(
      `SELECT thread_id, role, author_name, content, created_at FROM talk_messages
       WHERE thread_id = ? ORDER BY id DESC LIMIT ?`,
    );
    this.#insert = db.prepare(
      `INSERT INTO talk_messages (thread_id, role, author_name, content, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    );
  }

  listRecentByThread(threadId: string, limit: number): TalkMessage[] {
    const rows = this.#selectRecent.all(threadId, limit) as unknown as TalkMessageRow[];
    return rows.reverse().map((row) => ({
      threadId: row.thread_id,
      role: row.role,
      authorName: row.author_name,
      content: row.content,
      createdAt: new Date(row.created_at),
    }));
  }

  addAll(messages: TalkMessage[]): void {
    transaction(this.#db, () => {
      for (const m of messages) {
        this.#insert.run(m.threadId, m.role, m.authorName, m.content, m.createdAt.getTime());
      }
    });
  }
}

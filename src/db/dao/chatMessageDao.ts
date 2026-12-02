import type { DatabaseSync, StatementSync } from 'node:sqlite';

export interface ChatMessage {
  userId: string;
  content: string;
  createdAt: Date;
}

/** Stores what each user said to the bot via mentions. */
export interface ChatMessageDao {
  /** @returns The user's latest messages, oldest first */
  listRecentByUser(userId: string, limit: number): ChatMessage[];
  add(message: ChatMessage): void;
}

interface ChatMessageRow {
  user_id: string;
  content: string;
  created_at: number;
}

export class SqliteChatMessageDao implements ChatMessageDao {
  readonly #selectRecent: StatementSync;
  readonly #insert: StatementSync;

  constructor(db: DatabaseSync) {
    this.#selectRecent = db.prepare(
      `SELECT user_id, content, created_at FROM chat_messages
       WHERE user_id = ? ORDER BY id DESC LIMIT ?`,
    );
    this.#insert = db.prepare(
      'INSERT INTO chat_messages (user_id, content, created_at) VALUES (?, ?, ?)',
    );
  }

  listRecentByUser(userId: string, limit: number): ChatMessage[] {
    const rows = this.#selectRecent.all(userId, limit) as unknown as ChatMessageRow[];
    return rows.reverse().map((row) => ({
      userId: row.user_id,
      content: row.content,
      createdAt: new Date(row.created_at),
    }));
  }

  add(message: ChatMessage): void {
    this.#insert.run(message.userId, message.content, message.createdAt.getTime());
  }
}

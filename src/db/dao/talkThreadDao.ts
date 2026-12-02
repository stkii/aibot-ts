import type { DatabaseSync, StatementSync } from 'node:sqlite';

export interface TalkThread {
  threadId: string;
  ownerId: string;
  createdAt: Date;
}

/** Tracks the Discord threads started with the /talk command. */
export interface TalkThreadDao {
  exists(threadId: string): boolean;
  add(thread: TalkThread): void;
}

export class SqliteTalkThreadDao implements TalkThreadDao {
  readonly #selectExists: StatementSync;
  readonly #insert: StatementSync;

  constructor(db: DatabaseSync) {
    this.#selectExists = db.prepare('SELECT 1 FROM talk_threads WHERE thread_id = ?');
    this.#insert = db.prepare(
      'INSERT INTO talk_threads (thread_id, owner_id, created_at) VALUES (?, ?, ?)',
    );
  }

  exists(threadId: string): boolean {
    return this.#selectExists.get(threadId) !== undefined;
  }

  add(thread: TalkThread): void {
    this.#insert.run(thread.threadId, thread.ownerId, thread.createdAt.getTime());
  }
}

import type { DatabaseSync, StatementSync } from 'node:sqlite';

/** "chat" is a reply from the model; "embedding" is a memory search or save. */
export type UsageKind = 'chat' | 'embedding';

export interface UsageRecord {
  guildId: string;
  /** User the work was done for, or null for work no user asked for. */
  userId: string | null;
  kind: UsageKind;
  inputTokens: number;
  outputTokens: number;
  createdAt: Date;
}

export interface UsageTotal {
  kind: UsageKind;
  requests: number;
  inputTokens: number;
  outputTokens: number;
}

export interface UserUsage {
  userId: string;
  requests: number;
  totalTokens: number;
}

export interface UsageBucket {
  /** Position of the bucket counted from the start time, starting at 0. */
  index: number;
  totalTokens: number;
}

/** Stores how many tokens the bot used, per API call. */
export interface UsageDao {
  add(record: UsageRecord): void;
  /** @returns Totals per kind of usage since the given time */
  totalsByKind(guildId: string, since: Date): UsageTotal[];
  /** @returns The users with the most requests since the given time */
  topUsers(guildId: string, since: Date, limit: number): UserUsage[];
  /**
   * Sums tokens into fixed-width time buckets starting at `since`.
   * @returns Only the buckets that have usage
   */
  tokensByBucket(guildId: string, since: Date, bucketMs: number): UsageBucket[];
}

export class SqliteUsageDao implements UsageDao {
  readonly #insert: StatementSync;
  readonly #totals: StatementSync;
  readonly #topUsers: StatementSync;
  readonly #buckets: StatementSync;

  constructor(db: DatabaseSync) {
    this.#insert = db.prepare(
      `INSERT INTO usage_events (guild_id, user_id, kind, input_tokens, output_tokens, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    this.#totals = db.prepare(
      `SELECT kind, COUNT(*) AS requests,
              SUM(input_tokens) AS inputTokens, SUM(output_tokens) AS outputTokens
       FROM usage_events WHERE guild_id = ? AND created_at >= ?
       GROUP BY kind`,
    );
    this.#topUsers = db.prepare(
      `SELECT user_id AS userId, COUNT(*) AS requests,
              SUM(input_tokens + output_tokens) AS totalTokens
       FROM usage_events WHERE guild_id = ? AND created_at >= ? AND user_id IS NOT NULL
       GROUP BY user_id ORDER BY requests DESC, totalTokens DESC LIMIT ?`,
    );
    this.#buckets = db.prepare(
      // Parameters are bound as REAL, so truncate the division explicitly
      `SELECT CAST((created_at - ?) / ? AS INTEGER) AS "index", SUM(input_tokens + output_tokens) AS totalTokens
       FROM usage_events WHERE guild_id = ? AND created_at >= ?
       GROUP BY 1 ORDER BY 1`,
    );
  }

  add(record: UsageRecord): void {
    this.#insert.run(
      record.guildId,
      record.userId,
      record.kind,
      record.inputTokens,
      record.outputTokens,
      record.createdAt.getTime(),
    );
  }

  totalsByKind(guildId: string, since: Date): UsageTotal[] {
    return this.#totals.all(guildId, since.getTime()) as unknown as UsageTotal[];
  }

  topUsers(guildId: string, since: Date, limit: number): UserUsage[] {
    return this.#topUsers.all(guildId, since.getTime(), limit) as unknown as UserUsage[];
  }

  tokensByBucket(guildId: string, since: Date, bucketMs: number): UsageBucket[] {
    const start = since.getTime();
    return this.#buckets.all(start, bucketMs, guildId, start) as unknown as UsageBucket[];
  }
}

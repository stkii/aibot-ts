import type { DatabaseSync, StatementSync } from 'node:sqlite';

/**
 * A long-term memory. Each memory is either about one user or shared by the whole guild.
 * A user can see the memories about them and the shared ones, never those about another user.
 */
export interface Memory {
  id: number;
  guildId: string;
  /** User the memory is about, or null when it is shared by the whole guild. */
  aboutUserId: string | null;
  content: string;
  /** Null until an embedding has been computed. */
  embedding: Float32Array | null;
  /** Model the embedding was computed with. */
  embeddingModel: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MemoryEmbedding {
  embedding: Float32Array;
  embeddingModel: string;
}

export interface NewMemory extends MemoryEmbedding {
  guildId: string;
  aboutUserId: string | null;
  content: string;
  savedAt: Date;
}

export interface MemoryGuildPage extends MemoryPage {
  /** Keeps only memories about this user. Every memory in the guild is included when omitted. */
  aboutUserId?: string | undefined;
}

export interface MemoryUpdate extends MemoryEmbedding {
  content: string;
  savedAt: Date;
}

export interface MemoryPage {
  limit: number;
  offset: number;
  /** Keeps only memories whose ID starts with, or whose content contains, this text. */
  contains?: string | undefined;
}

/**
 * Stores long-term memories. Methods use three scopes:
 * - "about": memories about one user (or the shared ones when the user is null)
 * - "visible to": memories about the user plus the shared ones
 * - "in guild": every memory in the guild, for server administrators
 */
export interface MemoryDao {
  /** @returns Every memory visible to the user */
  listVisibleTo(guildId: string, userId: string): Memory[];
  /** @returns Every memory about the user, or the shared ones when `aboutUserId` is null */
  listAbout(guildId: string, aboutUserId: string | null): Memory[];
  /**
   * @returns Memories without an embedding from the given model, oldest first.
   *   Storing an embedding removes a memory from this list.
   */
  listStale(embeddingModel: string, limit: number): Memory[];
  /** @returns How many memories are about the user */
  countAbout(guildId: string, userId: string): number;
  /** @returns One page of memories about the user, most recently updated first */
  pageAbout(guildId: string, userId: string, page: MemoryPage): Memory[];
  /** @returns How many memories the guild has, or how many are about one user when given */
  countInGuild(guildId: string, aboutUserId?: string): number;
  /** @returns One page of the guild's memories, most recently updated first */
  pageInGuild(guildId: string, page: MemoryGuildPage): Memory[];
  /** @returns The new memory's ID */
  insert(memory: NewMemory): number;
  /** Replaces a memory's content and embedding. */
  update(id: number, memory: MemoryUpdate): void;
  /** Stores an embedding computed later, e.g. after the embedding model changed. */
  updateEmbedding(id: number, embedding: MemoryEmbedding): void;
  /** @returns Whether a memory visible to the user was deleted */
  deleteVisibleTo(guildId: string, userId: string, id: number): boolean;
  /** @returns Whether a memory about the user was deleted */
  deleteAbout(guildId: string, userId: string, id: number): boolean;
  /** @returns How many memories about the user were deleted */
  deleteAllAbout(guildId: string, userId: string): number;
  /** @returns Whether a memory in the guild was deleted */
  deleteInGuild(guildId: string, id: number): boolean;
}

interface MemoryRow {
  id: number;
  guild_id: string;
  user_id: string | null;
  content: string;
  embedding: Uint8Array | null;
  embedding_model: string | null;
  created_at: number;
  updated_at: number;
}

const COLUMNS =
  'id, guild_id, user_id, content, embedding, embedding_model, created_at, updated_at';
const VISIBLE_TO = 'guild_id = ? AND (user_id = ? OR user_id IS NULL)';
const ABOUT = 'guild_id = ? AND user_id IS ?';
/* Binds (guildId, aboutUserId or null, aboutUserId or null); null means every user. */
const IN_GUILD = 'guild_id = ? AND (? IS NULL OR user_id = ?)';
const CONTAINS = "(CAST(id AS TEXT) LIKE ? ESCAPE '\\' OR content LIKE ? ESCAPE '\\')";

/** Escapes LIKE wildcards so the text matches literally. */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

function toBlob(vector: Float32Array): Uint8Array {
  return new Uint8Array(vector.buffer, vector.byteOffset, vector.byteLength);
}

function fromBlob(blob: Uint8Array): Float32Array {
  // Copy so the vector is aligned regardless of where SQLite's buffer starts
  return new Float32Array(blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.byteLength));
}

function toMemory(row: MemoryRow): Memory {
  return {
    id: row.id,
    guildId: row.guild_id,
    aboutUserId: row.user_id,
    content: row.content,
    embedding: row.embedding ? fromBlob(row.embedding) : null,
    embeddingModel: row.embedding_model,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

export class SqliteMemoryDao implements MemoryDao {
  readonly #selectVisibleTo: StatementSync;
  readonly #selectAbout: StatementSync;
  readonly #selectStale: StatementSync;
  readonly #countAbout: StatementSync;
  readonly #pageAbout: StatementSync;
  readonly #insert: StatementSync;
  readonly #update: StatementSync;
  readonly #updateEmbedding: StatementSync;
  readonly #deleteVisibleTo: StatementSync;
  readonly #deleteAbout: StatementSync;
  readonly #deleteAllAbout: StatementSync;
  readonly #countInGuild: StatementSync;
  readonly #pageInGuild: StatementSync;
  readonly #deleteInGuild: StatementSync;

  constructor(db: DatabaseSync) {
    this.#selectVisibleTo = db.prepare(`SELECT ${COLUMNS} FROM memories WHERE ${VISIBLE_TO}`);
    this.#selectAbout = db.prepare(`SELECT ${COLUMNS} FROM memories WHERE ${ABOUT}`);
    this.#selectStale = db.prepare(
      `SELECT ${COLUMNS} FROM memories
       WHERE embedding IS NULL OR embedding_model IS NOT ? ORDER BY id LIMIT ?`,
    );
    this.#countAbout = db.prepare(`SELECT COUNT(*) AS count FROM memories WHERE ${ABOUT}`);
    this.#pageAbout = db.prepare(
      `SELECT ${COLUMNS} FROM memories
       WHERE ${ABOUT} AND ${CONTAINS}
       ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?`,
    );
    this.#insert = db.prepare(
      `INSERT INTO memories (guild_id, user_id, content, embedding, embedding_model, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    this.#update = db.prepare(
      `UPDATE memories SET content = ?, embedding = ?, embedding_model = ?, updated_at = ?
       WHERE id = ?`,
    );
    this.#updateEmbedding = db.prepare(
      'UPDATE memories SET embedding = ?, embedding_model = ? WHERE id = ?',
    );
    this.#deleteVisibleTo = db.prepare(`DELETE FROM memories WHERE ${VISIBLE_TO} AND id = ?`);
    this.#deleteAbout = db.prepare(`DELETE FROM memories WHERE ${ABOUT} AND id = ?`);
    this.#deleteAllAbout = db.prepare(`DELETE FROM memories WHERE ${ABOUT}`);
    this.#countInGuild = db.prepare(`SELECT COUNT(*) AS count FROM memories WHERE ${IN_GUILD}`);
    this.#pageInGuild = db.prepare(
      `SELECT ${COLUMNS} FROM memories
       WHERE ${IN_GUILD} AND ${CONTAINS}
       ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?`,
    );
    this.#deleteInGuild = db.prepare('DELETE FROM memories WHERE guild_id = ? AND id = ?');
  }

  countInGuild(guildId: string, aboutUserId?: string): number {
    const user = aboutUserId ?? null;
    const row = this.#countInGuild.get(guildId, user, user) as { count: number };
    return row.count;
  }

  pageInGuild(
    guildId: string,
    { aboutUserId, limit, offset, contains }: MemoryGuildPage,
  ): Memory[] {
    const user = aboutUserId ?? null;
    const text = escapeLike(contains?.trim() ?? '');
    const rows = this.#pageInGuild.all(
      guildId,
      user,
      user,
      `${text}%`,
      `%${text}%`,
      limit,
      offset,
    ) as unknown as MemoryRow[];
    return rows.map(toMemory);
  }

  deleteInGuild(guildId: string, id: number): boolean {
    return this.#deleteInGuild.run(guildId, id).changes > 0;
  }

  listVisibleTo(guildId: string, userId: string): Memory[] {
    const rows = this.#selectVisibleTo.all(guildId, userId) as unknown as MemoryRow[];
    return rows.map(toMemory);
  }

  listAbout(guildId: string, aboutUserId: string | null): Memory[] {
    const rows = this.#selectAbout.all(guildId, aboutUserId) as unknown as MemoryRow[];
    return rows.map(toMemory);
  }

  listStale(embeddingModel: string, limit: number): Memory[] {
    const rows = this.#selectStale.all(embeddingModel, limit) as unknown as MemoryRow[];
    return rows.map(toMemory);
  }

  countAbout(guildId: string, userId: string): number {
    const row = this.#countAbout.get(guildId, userId) as { count: number };
    return row.count;
  }

  pageAbout(guildId: string, userId: string, { limit, offset, contains }: MemoryPage): Memory[] {
    const text = escapeLike(contains?.trim() ?? '');
    const rows = this.#pageAbout.all(
      guildId,
      userId,
      `${text}%`,
      `%${text}%`,
      limit,
      offset,
    ) as unknown as MemoryRow[];
    return rows.map(toMemory);
  }

  insert(memory: NewMemory): number {
    const at = memory.savedAt.getTime();
    const { lastInsertRowid } = this.#insert.run(
      memory.guildId,
      memory.aboutUserId,
      memory.content,
      toBlob(memory.embedding),
      memory.embeddingModel,
      at,
      at,
    );
    return Number(lastInsertRowid);
  }

  update(id: number, memory: MemoryUpdate): void {
    this.#update.run(
      memory.content,
      toBlob(memory.embedding),
      memory.embeddingModel,
      memory.savedAt.getTime(),
      id,
    );
  }

  updateEmbedding(id: number, { embedding, embeddingModel }: MemoryEmbedding): void {
    this.#updateEmbedding.run(toBlob(embedding), embeddingModel, id);
  }

  deleteVisibleTo(guildId: string, userId: string, id: number): boolean {
    return this.#deleteVisibleTo.run(guildId, userId, id).changes > 0;
  }

  deleteAbout(guildId: string, userId: string, id: number): boolean {
    return this.#deleteAbout.run(guildId, userId, id).changes > 0;
  }

  deleteAllAbout(guildId: string, userId: string): number {
    return Number(this.#deleteAllAbout.run(guildId, userId).changes);
  }
}

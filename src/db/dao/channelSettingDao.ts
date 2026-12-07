import type { DatabaseSync, StatementSync } from 'node:sqlite';

export interface ChannelSetting {
  channelId: string;
  enabled: boolean;
}

/** Stores, per channel, whether the bot responds to mentions there. */
export interface ChannelSettingDao {
  /** @returns The channel's setting, or null when it has none */
  get(guildId: string, channelId: string): boolean | null;
  set(guildId: string, channelId: string, enabled: boolean): void;
  /** @returns Whether the channel had a setting */
  delete(guildId: string, channelId: string): boolean;
  /** @returns How many channel settings were deleted */
  deleteAll(guildId: string): number;
  list(guildId: string): ChannelSetting[];
}

interface ChannelSettingRow {
  channel_id: string;
  enabled: number;
}

export class SqliteChannelSettingDao implements ChannelSettingDao {
  readonly #select: StatementSync;
  readonly #upsert: StatementSync;
  readonly #delete: StatementSync;
  readonly #deleteAll: StatementSync;
  readonly #selectAll: StatementSync;

  constructor(db: DatabaseSync) {
    this.#select = db.prepare(
      'SELECT enabled FROM channel_settings WHERE guild_id = ? AND channel_id = ?',
    );
    this.#upsert = db.prepare(
      `INSERT INTO channel_settings (guild_id, channel_id, enabled) VALUES (?, ?, ?)
       ON CONFLICT (guild_id, channel_id) DO UPDATE SET enabled = excluded.enabled`,
    );
    this.#delete = db.prepare('DELETE FROM channel_settings WHERE guild_id = ? AND channel_id = ?');
    this.#deleteAll = db.prepare('DELETE FROM channel_settings WHERE guild_id = ?');
    this.#selectAll = db.prepare(
      'SELECT channel_id, enabled FROM channel_settings WHERE guild_id = ? ORDER BY channel_id',
    );
  }

  get(guildId: string, channelId: string): boolean | null {
    const row = this.#select.get(guildId, channelId) as { enabled: number } | undefined;
    return row ? row.enabled === 1 : null;
  }

  set(guildId: string, channelId: string, enabled: boolean): void {
    this.#upsert.run(guildId, channelId, enabled ? 1 : 0);
  }

  delete(guildId: string, channelId: string): boolean {
    return this.#delete.run(guildId, channelId).changes > 0;
  }

  deleteAll(guildId: string): number {
    return Number(this.#deleteAll.run(guildId).changes);
  }

  list(guildId: string): ChannelSetting[] {
    const rows = this.#selectAll.all(guildId) as unknown as ChannelSettingRow[];
    return rows.map((row) => ({ channelId: row.channel_id, enabled: row.enabled === 1 }));
  }
}

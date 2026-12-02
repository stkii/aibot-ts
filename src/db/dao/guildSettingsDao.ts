import type { DatabaseSync, StatementSync } from 'node:sqlite';

/** Stores settings that apply to a whole guild. Null means the setting is unset. */
export interface GuildSettingsDao {
  getPersona(guildId: string): string | null;
  setPersona(guildId: string, persona: string | null): void;
  getChannelsDefault(guildId: string): boolean | null;
  setChannelsDefault(guildId: string, enabled: boolean): void;
}

interface GuildSettingsRow {
  persona: string | null;
  channels_default: number | null;
}

export class SqliteGuildSettingsDao implements GuildSettingsDao {
  readonly #select: StatementSync;
  readonly #upsertPersona: StatementSync;
  readonly #upsertChannelsDefault: StatementSync;

  constructor(db: DatabaseSync) {
    this.#select = db.prepare(
      'SELECT persona, channels_default FROM guild_settings WHERE guild_id = ?',
    );
    this.#upsertPersona = db.prepare(
      `INSERT INTO guild_settings (guild_id, persona) VALUES (?, ?)
       ON CONFLICT (guild_id) DO UPDATE SET persona = excluded.persona`,
    );
    this.#upsertChannelsDefault = db.prepare(
      `INSERT INTO guild_settings (guild_id, channels_default) VALUES (?, ?)
       ON CONFLICT (guild_id) DO UPDATE SET channels_default = excluded.channels_default`,
    );
  }

  #get(guildId: string): GuildSettingsRow | undefined {
    return this.#select.get(guildId) as GuildSettingsRow | undefined;
  }

  getPersona(guildId: string): string | null {
    return this.#get(guildId)?.persona ?? null;
  }

  setPersona(guildId: string, persona: string | null): void {
    this.#upsertPersona.run(guildId, persona);
  }

  getChannelsDefault(guildId: string): boolean | null {
    const value = this.#get(guildId)?.channels_default;
    return value === null || value === undefined ? null : value === 1;
  }

  setChannelsDefault(guildId: string, enabled: boolean): void {
    this.#upsertChannelsDefault.run(guildId, enabled ? 1 : 0);
  }
}

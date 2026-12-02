import type { GuildSettingsDao } from '../../db/dao';

/* Longest character setting a server can save. */
const MAX_PERSONA_LENGTH = 2000;

/** Reads a guild's character setting; null means the built-in character. */
export type PersonaLookup = (guildId: string) => string | null;

/** The bot's character setting for each guild. */
export interface PersonaSettings {
  /** Longest character setting that can be saved. */
  readonly maxLength: number;
  get: PersonaLookup;
  /**
   * Saves the character setting. Blank text resets it to the built-in character.
   * @throws When the text is longer than `maxLength`
   */
  set(guildId: string, persona: string): void;
  /** Goes back to the built-in character. */
  reset(guildId: string): void;
}

export function createPersonaSettings(deps: { guildSettings: GuildSettingsDao }): PersonaSettings {
  return {
    maxLength: MAX_PERSONA_LENGTH,
    get: (guildId) => deps.guildSettings.getPersona(guildId),
    set(guildId, persona) {
      const text = persona.trim();
      if (text.length > MAX_PERSONA_LENGTH) {
        throw new Error(`The persona must be at most ${MAX_PERSONA_LENGTH} characters`);
      }
      deps.guildSettings.setPersona(guildId, text || null);
    },
    reset: (guildId) => deps.guildSettings.setPersona(guildId, null),
  };
}

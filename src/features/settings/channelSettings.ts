import type {
  ChannelSetting,
  ChannelSettingDao,
  GuildSettingsDao,
  Transaction,
} from '../../db/dao';

/* Channels without a setting respond to mentions unless a server changes this. */
const DEFAULT_ENABLED = true;

/** Answers whether the bot responds to mentions in a channel. */
export interface ChannelAccess {
  /**
   * A channel's own setting wins, then its parent's (for threads), then the guild default.
   * @param parentId - Parent channel of a thread, or null for other channels
   */
  isEnabled(guildId: string, channelId: string, parentId: string | null): boolean;
}

/** Where in a guild the bot responds to mentions. */
export interface ChannelSettings extends ChannelAccess {
  /** Enables or disables the bot in one channel, overriding the default. */
  set(guildId: string, channelId: string, enabled: boolean): void;
  /** @returns The channel's own setting, or null when it has none */
  getOverride(guildId: string, channelId: string): boolean | null;
  /** Removes a channel's own setting so it follows its parent or the default again. */
  unset(guildId: string, channelId: string): void;
  /** @returns Whether channels without their own setting respond */
  getDefault(guildId: string): boolean;
  /**
   * Enables or disables the bot in every channel by changing the default and
   * removing every channel's own setting.
   * @returns How many channel settings were removed
   */
  setAll(guildId: string, enabled: boolean): number;
  /** @returns Channels that have their own setting */
  listOverrides(guildId: string): ChannelSetting[];
}

export function createChannelSettings(deps: {
  guildSettings: GuildSettingsDao;
  channelSettings: ChannelSettingDao;
  transaction: Transaction;
}): ChannelSettings {
  const getDefault = (guildId: string) =>
    deps.guildSettings.getChannelsDefault(guildId) ?? DEFAULT_ENABLED;

  return {
    isEnabled(guildId, channelId, parentId) {
      return (
        deps.channelSettings.get(guildId, channelId) ??
        (parentId ? deps.channelSettings.get(guildId, parentId) : null) ??
        getDefault(guildId)
      );
    },
    set: (guildId, channelId, enabled) => deps.channelSettings.set(guildId, channelId, enabled),
    getOverride: (guildId, channelId) => deps.channelSettings.get(guildId, channelId),
    unset(guildId, channelId) {
      deps.channelSettings.delete(guildId, channelId);
    },
    getDefault,
    setAll: (guildId, enabled) =>
      deps.transaction(() => {
        deps.guildSettings.setChannelsDefault(guildId, enabled);
        return deps.channelSettings.deleteAll(guildId);
      }),
    listOverrides: (guildId) => deps.channelSettings.list(guildId),
  };
}

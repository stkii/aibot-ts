import type { ChannelSetting, ChannelSettingDao, GuildSettingsDao } from '../../db/dao';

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
  /**
   * Removes a channel's own setting so it follows the default again.
   * @returns Whether the channel had a setting
   */
  unset(guildId: string, channelId: string): boolean;
  /** @returns Whether channels without their own setting respond */
  getDefault(guildId: string): boolean;
  setDefault(guildId: string, enabled: boolean): void;
  /** @returns Channels that have their own setting */
  listOverrides(guildId: string): ChannelSetting[];
}

export function createChannelSettings(deps: {
  guildSettings: GuildSettingsDao;
  channelSettings: ChannelSettingDao;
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
    unset: (guildId, channelId) => deps.channelSettings.delete(guildId, channelId),
    getDefault,
    setDefault: (guildId, enabled) => deps.guildSettings.setChannelsDefault(guildId, enabled),
    listOverrides: (guildId) => deps.channelSettings.list(guildId),
  };
}

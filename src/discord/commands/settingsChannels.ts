import { ChannelType, EmbedBuilder, MessageFlags } from 'discord.js';

import type { ChannelSettings } from '../../features/settings/channelSettings';
import type { SlashCommand } from '../types';
import { EMBED_COLOR } from '../ui';
import { adminCommand } from './adminCommand';

/* Channels the bot can chat in. Threads fall back to their parent's setting. */
const CHAT_CHANNEL_TYPES = [
  ChannelType.GuildText,
  ChannelType.GuildAnnouncement,
  ChannelType.GuildForum,
  ChannelType.GuildVoice,
  ChannelType.PublicThread,
  ChannelType.PrivateThread,
  ChannelType.AnnouncementThread,
] as const;

const setData = adminCommand(
  'settings-channels-set',
  'チャンネルごとに、メンションに反応するかを設定します',
)
  .addChannelOption((opt) =>
    opt
      .setName('channel')
      .setDescription('チャンネル')
      .setRequired(true)
      .addChannelTypes(...CHAT_CHANNEL_TYPES),
  )
  .addBooleanOption((opt) =>
    opt.setName('enabled').setDescription('このチャンネルで反応するか').setRequired(true),
  );

const unsetData = adminCommand(
  'settings-channels-unset',
  'チャンネルの個別設定を解除して、デフォルトに従うようにします',
).addChannelOption((opt) =>
  opt
    .setName('channel')
    .setDescription('チャンネル')
    .setRequired(true)
    .addChannelTypes(...CHAT_CHANNEL_TYPES),
);

const defaultData = adminCommand(
  'settings-channels-default',
  '個別設定のないチャンネルで、メンションに反応するかを設定します',
).addBooleanOption((opt) =>
  opt.setName('enabled').setDescription('デフォルトで反応するか').setRequired(true),
);

const listData = adminCommand(
  'settings-channels-list',
  'メンションに反応するチャンネルの設定を表示します',
);

export const settingsChannelsCommandData = [setData, unsetData, defaultData, listData];

const respondText = (enabled: boolean) => (enabled ? '反応する' : '反応しない');

/**
 * Creates the commands that choose where the bot responds to mentions.
 * @param channels - Channel settings of each guild
 */
export function createSettingsChannelsCommands(channels: ChannelSettings): SlashCommand[] {
  return [
    {
      data: setData,
      async execute(interaction) {
        if (!interaction.inCachedGuild()) return;
        const channel = interaction.options.getChannel('channel', true);
        const enabled = interaction.options.getBoolean('enabled', true);
        channels.set(interaction.guildId, channel.id, enabled);
        await interaction.reply({
          content: `${channel} では${respondText(enabled)}ようにしました。`,
          flags: MessageFlags.Ephemeral,
        });
      },
    },
    {
      data: unsetData,
      async execute(interaction) {
        if (!interaction.inCachedGuild()) return;
        const channel = interaction.options.getChannel('channel', true);
        const removed = channels.unset(interaction.guildId, channel.id);
        await interaction.reply({
          content: removed
            ? `${channel} の個別設定を解除しました（デフォルトに従います）。`
            : `${channel} には個別設定がありません。`,
          flags: MessageFlags.Ephemeral,
        });
      },
    },
    {
      data: defaultData,
      async execute(interaction) {
        if (!interaction.inCachedGuild()) return;
        const enabled = interaction.options.getBoolean('enabled', true);
        channels.setDefault(interaction.guildId, enabled);
        await interaction.reply({
          content: `個別設定のないチャンネルでは${respondText(enabled)}ようにしました。`,
          flags: MessageFlags.Ephemeral,
        });
      },
    },
    {
      data: listData,
      async execute(interaction) {
        if (!interaction.inCachedGuild()) return;
        const overrides = channels.listOverrides(interaction.guildId);
        const embed = new EmbedBuilder()
          .setColor(EMBED_COLOR)
          .setTitle('反応するチャンネル')
          .addFields(
            {
              name: 'デフォルト',
              value: channels.getDefault(interaction.guildId) ? '✅ 反応する' : '🚫 反応しない',
            },
            {
              name: '個別設定',
              value:
                overrides.length > 0
                  ? overrides.map((o) => `${o.enabled ? '✅' : '🚫'} <#${o.channelId}>`).join('\n')
                  : 'なし',
            },
          )
          .setFooter({ text: 'スレッドは個別設定がなければ親チャンネルの設定に従います' });
        await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      },
    },
  ];
}

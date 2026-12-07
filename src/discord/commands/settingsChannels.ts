import { ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, MessageFlags } from 'discord.js';

import type { ChannelSettings } from '../../features/settings/channelSettings';
import type { SlashCommand } from '../types';
import { askWithButtons, EMBED_COLOR } from '../ui';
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

const ENABLE_ID = 'channels:enable';
const DISABLE_ID = 'channels:disable';
const FOLLOW_ID = 'channels:follow';

const setData = adminCommand(
  'settings-channels-set',
  'チャンネルを選んで、メンションに反応するかを設定します',
).addChannelOption((opt) =>
  opt
    .setName('channel')
    .setDescription('チャンネル')
    .setRequired(true)
    .addChannelTypes(...CHAT_CHANNEL_TYPES),
);

const enableAllData = adminCommand(
  'settings-channels-enable-all',
  'すべてのチャンネルでメンションに反応するようにします（個別設定は消えます）',
);

const disableAllData = adminCommand(
  'settings-channels-disable-all',
  'すべてのチャンネルでメンションに反応しないようにします（個別設定は消えます）',
);

const listData = adminCommand(
  'settings-channels-list',
  'メンションに反応するチャンネルの設定を表示します',
);

export const settingsChannelsCommandData = [setData, enableAllData, disableAllData, listData];

const respondText = (enabled: boolean) => (enabled ? '反応する' : '反応しない');

/**
 * Creates the commands that choose where the bot responds to mentions.
 * @param channels - Channel settings of each guild
 */
export function createSettingsChannelsCommands(channels: ChannelSettings): SlashCommand[] {
  /** Creates a command that applies one choice to every channel. */
  function setAllCommand(data: SlashCommand['data'], enabled: boolean): SlashCommand {
    return {
      data,
      async execute(interaction) {
        if (!interaction.inCachedGuild()) return;
        const cleared = channels.setAll(interaction.guildId, enabled);
        await interaction.reply({
          content: `すべてのチャンネルで${respondText(enabled)}ようにしました（消えた個別設定: ${cleared} 件）。\`/talk\` のスレッドでは、この設定に関係なく返答します。`,
          flags: MessageFlags.Ephemeral,
        });
      },
    };
  }

  return [
    {
      data: setData,
      async execute(interaction) {
        if (!interaction.inCachedGuild()) return;
        const { guildId } = interaction;
        const channel = interaction.options.getChannel('channel', true);
        const parentId = 'isThread' in channel && channel.isThread() ? channel.parentId : null;
        const current = channels.isEnabled(guildId, channel.id, parentId);
        // Without its own setting a thread follows its parent, other channels the guild default
        const followTarget = parentId ? '親チャンネル' : '全体の設定';
        const source =
          channels.getOverride(guildId, channel.id) === null
            ? `${followTarget}に合わせています`
            : '個別に設定しています';

        const button = await askWithButtons(
          interaction,
          `${channel} でメンションに反応しますか？（今の設定: ${respondText(current)}・${source}）`,
          [
            new ButtonBuilder()
              .setCustomId(ENABLE_ID)
              .setLabel('反応する')
              .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
              .setCustomId(DISABLE_ID)
              .setLabel('反応しない')
              .setStyle(ButtonStyle.Danger),
            new ButtonBuilder()
              .setCustomId(FOLLOW_ID)
              .setLabel(`${followTarget}に合わせる`)
              .setStyle(ButtonStyle.Secondary),
          ],
        );
        if (!button) return;

        if (button.customId === FOLLOW_ID) {
          channels.unset(guildId, channel.id);
          const followed = channels.isEnabled(guildId, channel.id, parentId);
          await button.update({
            content: `${channel} は${followTarget}に合わせるようにしました（今の設定: ${respondText(followed)}）。`,
            components: [],
          });
          return;
        }

        const enabled = button.customId === ENABLE_ID;
        channels.set(guildId, channel.id, enabled);
        await button.update({
          content: `${channel} では${respondText(enabled)}ようにしました。`,
          components: [],
        });
      },
    },
    setAllCommand(enableAllData, true),
    setAllCommand(disableAllData, false),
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
              name: '個別設定のないチャンネル',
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

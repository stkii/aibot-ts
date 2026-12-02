import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  codeBlock,
  EmbedBuilder,
  MessageFlags,
} from 'discord.js';

import type { UsagePeriod } from '../../features/usage/usagePeriod';
import type { UsageReport, UsageReports, UsageTotal } from '../../features/usage/usageReports';
import { logger } from '../../logger';
import type { SlashCommand } from '../types';
import { EMBED_COLOR } from '../ui';
import { renderUsageChart } from '../usageChart';
import { adminCommand } from './adminCommand';

/* How long the period buttons keep working. */
const BUTTON_TIMEOUT_MS = 5 * 60_000;
const BUTTON_PREFIX = 'usage:';

const PERIOD_LABELS: Record<UsagePeriod, string> = { today: '今日', week: '今週', month: '今月' };
const PERIODS = Object.keys(PERIOD_LABELS) as UsagePeriod[];
const KIND_LABELS: Record<UsageTotal['kind'], string> = {
  chat: '会話',
  embedding: '記憶の検索・保存',
};

const usageData = adminCommand('usage', 'このサーバーでのボットのトークン使用量を表示します');

export const usageCommandData = [usageData];

function periodFromButton(customId: string): UsagePeriod | null {
  const period = customId.slice(BUTTON_PREFIX.length);
  return customId.startsWith(BUTTON_PREFIX) && period in PERIOD_LABELS
    ? (period as UsagePeriod)
    : null;
}

function formatTotal(total: UsageTotal): string {
  const label = KIND_LABELS[total.kind];
  if (total.requests === 0) return `${label}: 0 回`;
  const tokens = total.inputTokens + total.outputTokens;
  return `${label}: ${total.requests.toLocaleString('ja-JP')} 回 ・ ${tokens.toLocaleString('ja-JP')} tokens（入力 ${total.inputTokens.toLocaleString('ja-JP')} / 出力 ${total.outputTokens.toLocaleString('ja-JP')}）`;
}

/** Builds the message for one period: a bar chart, totals, top users and period buttons. */
function buildView(report: UsageReport) {
  const embed = new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle(`使用量 ${PERIOD_LABELS[report.period]}`)
    .setDescription(codeBlock(renderUsageChart(report.buckets)))
    .addFields(
      { name: '期間の合計', value: report.totals.map(formatTotal).join('\n') },
      {
        name: 'よく話しかけている人',
        value:
          report.topUsers.length > 0
            ? report.topUsers
                .map(
                  (u, i) =>
                    `${i + 1}. <@${u.userId}> ${u.requests.toLocaleString('ja-JP')} 回 ・ ${u.totalTokens.toLocaleString('ja-JP')} tokens`,
                )
                .join('\n')
            : 'なし',
      },
    )
    .setFooter({ text: 'トークン数（会話＋記憶） ・ 日本時間 ・ * は集計中の期間' });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    PERIODS.map((p) =>
      new ButtonBuilder()
        .setCustomId(`${BUTTON_PREFIX}${p}`)
        .setLabel(PERIOD_LABELS[p])
        .setStyle(p === report.period ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setDisabled(p === report.period),
    ),
  );

  return { embeds: [embed], components: [row] };
}

/**
 * Creates the /usage command, which shows the server's token usage for today, this week
 * or this month, switchable with buttons.
 * @param reports - Usage summaries of each guild
 */
export function createUsageCommands(reports: UsageReports): SlashCommand[] {
  return [
    {
      data: usageData,
      async execute(interaction) {
        if (!interaction.inCachedGuild()) return;
        const { guildId } = interaction;

        const response = await interaction.reply({
          ...buildView(reports.build(guildId, 'today')),
          flags: MessageFlags.Ephemeral,
          withResponse: true,
        });
        const message = response.resource?.message;
        if (!message) {
          logger.warn('usage.buttons_inactive', { reason: 'reply had no message' });
          return;
        }

        const collector = message.createMessageComponentCollector({
          componentType: ComponentType.Button,
          filter: (i) => i.user.id === interaction.user.id,
          time: BUTTON_TIMEOUT_MS,
        });
        collector.on('collect', async (button) => {
          const period = periodFromButton(button.customId);
          if (!period) return;
          try {
            await button.update(buildView(reports.build(guildId, period)));
          } catch (error) {
            logger.error('usage.update_failed', { guildId, period, error });
          }
        });
        // Remove the buttons once they stop working
        collector.on('end', () => {
          interaction.editReply({ components: [] }).catch((error: unknown) => {
            // The user may have dismissed the ephemeral message already
            logger.debug('usage.buttons_cleanup_failed', { guildId, error });
          });
        });
      },
    },
  ];
}

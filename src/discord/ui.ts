import {
  ActionRowBuilder,
  ButtonBuilder,
  type ButtonInteraction,
  ButtonStyle,
  type ChatInputCommandInteraction,
  ComponentType,
  DiscordjsError,
  DiscordjsErrorCodes,
  type EmbedBuilder,
  MessageFlags,
  TimestampStyles,
  time,
} from 'discord.js';

import { logger } from '../logger';

export const EMBED_COLOR = 0x5865f2;

const BUTTON_CHOICE_TIMEOUT_MS = 60_000;
/* How long the page buttons keep working. */
const PAGE_BUTTON_TIMEOUT_MS = 5 * 60_000;
const PREVIOUS_PAGE_ID = 'page:previous';
const NEXT_PAGE_ID = 'page:next';

/**
 * Shortens text to the given length, ending with an ellipsis when cut.
 * @param text - Text to shorten
 * @param max - Maximum length including the ellipsis
 */
export function truncate(text: string, max: number): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > max ? `${oneLine.slice(0, max - 1)}…` : oneLine;
}

/**
 * Formats a date as a Discord timestamp, shown in each viewer's time zone.
 * @param date - Date to show
 */
export function dateTag(date: Date): string {
  return time(date, TimestampStyles.ShortDate);
}

/** Whether the error means a component collector ended without collecting anything. */
function isCollectorEnded(error: unknown): boolean {
  return (
    error instanceof DiscordjsError && error.code === DiscordjsErrorCodes.InteractionCollectorError
  );
}

/**
 * Shows buttons in an ephemeral reply and waits for the user to press one.
 * @param interaction - Command interaction that has not been replied to yet
 * @param message - What is being asked
 * @param buttons - Choices, told apart by their custom IDs
 * @returns The button press to update, or null when timed out
 */
export async function askWithButtons(
  interaction: ChatInputCommandInteraction,
  message: string,
  buttons: ButtonBuilder[],
): Promise<ButtonInteraction | null> {
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(buttons);
  const response = await interaction.reply({
    content: message,
    components: [row],
    flags: MessageFlags.Ephemeral,
    withResponse: true,
  });
  const reply = response.resource?.message;
  if (!reply) throw new Error('The message with buttons was not returned');

  try {
    return await reply.awaitMessageComponent({
      componentType: ComponentType.Button,
      filter: (i) => i.user.id === interaction.user.id,
      time: BUTTON_CHOICE_TIMEOUT_MS,
    });
  } catch (error) {
    // Only "nobody pressed a button in time" is a cancellation; anything else is a real failure
    if (!isCollectorEnded(error)) throw error;
    await interaction.editReply({ content: '時間切れのためキャンセルしました。', components: [] });
    return null;
  }
}

/**
 * Asks the user to confirm a deletion with buttons in an ephemeral reply.
 * @param interaction - Command interaction that has not been replied to yet
 * @param message - What is being confirmed
 * @returns The button press to update when confirmed, or null when cancelled or timed out
 */
export async function confirm(
  interaction: ChatInputCommandInteraction,
  message: string,
): Promise<ButtonInteraction | null> {
  const button = await askWithButtons(interaction, message, [
    new ButtonBuilder().setCustomId('confirm').setLabel('削除する').setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId('cancel')
      .setLabel('キャンセル')
      .setStyle(ButtonStyle.Secondary),
  ]);
  if (!button) return null;

  if (button.customId !== 'confirm') {
    await button.update({ content: 'キャンセルしました。', components: [] });
    return null;
  }
  return button;
}

export interface PagedList {
  pageSize: number;
  /** @returns How many items there are now */
  count(): number;
  /** Builds the embed for one page. The footer is filled in by `showPages`. */
  render(range: { limit: number; offset: number }): EmbedBuilder;
}

/**
 * Shows a list in an ephemeral reply, one page at a time, with buttons to move between pages.
 * @param interaction - Command interaction that has not been replied to yet
 * @param list - What to show
 */
export async function showPages(
  interaction: ChatInputCommandInteraction,
  list: PagedList,
): Promise<void> {
  let page = 1;

  /** Builds the message for the current page. Items may have changed since the last one. */
  function buildView() {
    const total = list.count();
    const pages = Math.max(1, Math.ceil(total / list.pageSize));
    page = Math.min(Math.max(page, 1), pages);
    const embed = list
      .render({ limit: list.pageSize, offset: (page - 1) * list.pageSize })
      .setFooter({ text: `${page} / ${pages} ページ ・ 全${total}件` });
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(PREVIOUS_PAGE_ID)
        .setLabel('◀ 前へ')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(page === 1),
      new ButtonBuilder()
        .setCustomId(NEXT_PAGE_ID)
        .setLabel('次へ ▶')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(page === pages),
    );
    return { embeds: [embed], components: pages > 1 ? [row] : [] };
  }

  const view = buildView();
  const response = await interaction.reply({
    ...view,
    flags: MessageFlags.Ephemeral,
    withResponse: true,
  });
  if (view.components.length === 0) return;
  const message = response.resource?.message;
  if (!message) {
    logger.warn('pages.buttons_inactive', { reason: 'reply had no message' });
    return;
  }

  const collector = message.createMessageComponentCollector({
    componentType: ComponentType.Button,
    filter: (i) => i.user.id === interaction.user.id,
    time: PAGE_BUTTON_TIMEOUT_MS,
  });
  collector.on('collect', async (button) => {
    page += button.customId === NEXT_PAGE_ID ? 1 : -1;
    try {
      await button.update(buildView());
    } catch (error) {
      logger.error('pages.update_failed', { command: interaction.commandName, error });
    }
  });
  // Remove the buttons once they stop working
  collector.on('end', () => {
    interaction.editReply({ components: [] }).catch((error: unknown) => {
      // The user may have dismissed the ephemeral message already
      logger.debug('pages.buttons_cleanup_failed', { command: interaction.commandName, error });
    });
  });
}

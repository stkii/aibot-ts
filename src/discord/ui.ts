import {
  ActionRowBuilder,
  ButtonBuilder,
  type ButtonInteraction,
  ButtonStyle,
  type ChatInputCommandInteraction,
  ComponentType,
  DiscordjsError,
  DiscordjsErrorCodes,
  MessageFlags,
  TimestampStyles,
  time,
} from 'discord.js';

export const EMBED_COLOR = 0x5865f2;

const CONFIRM_TIMEOUT_MS = 60_000;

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
 * Asks the user to confirm with buttons in an ephemeral reply.
 * @param interaction - Command interaction that has not been replied to yet
 * @param message - What is being confirmed
 * @returns The button press to update when confirmed, or null when cancelled or timed out
 */
export async function confirm(
  interaction: ChatInputCommandInteraction,
  message: string,
): Promise<ButtonInteraction | null> {
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId('confirm').setLabel('削除する').setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId('cancel')
      .setLabel('キャンセル')
      .setStyle(ButtonStyle.Secondary),
  );
  const response = await interaction.reply({
    content: message,
    components: [row],
    flags: MessageFlags.Ephemeral,
    withResponse: true,
  });
  const reply = response.resource?.message;
  if (!reply) throw new Error('The confirmation message was not returned');

  let button: ButtonInteraction;
  try {
    button = await reply.awaitMessageComponent({
      componentType: ComponentType.Button,
      filter: (i) => i.user.id === interaction.user.id,
      time: CONFIRM_TIMEOUT_MS,
    });
  } catch (error) {
    // Only "nobody pressed a button in time" is a cancellation; anything else is a real failure
    if (!isCollectorEnded(error)) throw error;
    await interaction.editReply({ content: '時間切れのためキャンセルしました。', components: [] });
    return null;
  }

  if (button.customId !== 'confirm') {
    await button.update({ content: 'キャンセルしました。', components: [] });
    return null;
  }
  return button;
}

import { type Client, Events, type Interaction, MessageFlags } from 'discord.js';

import { logger } from '../../logger';
import type { SlashCommand } from '../types';

/**
 * Tells the user that handling their interaction failed.
 * @param interaction - Interaction that failed
 */
async function reportFailure(interaction: Interaction): Promise<void> {
  if (!interaction.isRepliable()) return;
  const content = 'エラーが発生しました。時間をおいてもう一度お試しください。';
  try {
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply(content);
    } else {
      await interaction.reply({ content, flags: MessageFlags.Ephemeral });
    }
  } catch (error) {
    logger.warn('interaction.report_failed', { error });
  }
}

async function handleInteraction(
  interaction: Interaction,
  commands: ReadonlyMap<string, SlashCommand>,
): Promise<void> {
  if (interaction.isChatInputCommand()) {
    const command = commands.get(interaction.commandName);
    if (!command) return;
    await command.execute(interaction);
    return;
  }

  if (interaction.isAutocomplete()) {
    await commands.get(interaction.commandName)?.autocomplete?.(interaction);
    return;
  }

  if (interaction.isModalSubmit()) {
    const commandName = interaction.customId.split(':')[0] ?? '';
    await commands.get(commandName)?.handleModal?.(interaction);
  }
}

/**
 * Routes slash commands, autocomplete requests and modal submissions in the allowed guild to their commands.
 * @param client - Discord client
 * @param deps.guildId - The only guild the bot responds in
 * @param deps.commands - Slash commands keyed by command name
 */
export function registerInteractionCreate(
  client: Client,
  deps: { guildId: string; commands: ReadonlyMap<string, SlashCommand> },
): void {
  client.on(Events.InteractionCreate, async (interaction) => {
    if (interaction.guildId !== deps.guildId) return;
    try {
      await handleInteraction(interaction, deps.commands);
    } catch (error) {
      logger.error('interaction.failed', { interactionId: interaction.id, error });
      await reportFailure(interaction);
    }
  });
}

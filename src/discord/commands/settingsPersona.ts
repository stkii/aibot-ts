import {
  EmbedBuilder,
  LabelBuilder,
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';

import type { PersonaSettings } from '../../features/settings/personaSettings';
import type { SlashCommand } from '../types';
import { EMBED_COLOR } from '../ui';
import { adminCommand } from './adminCommand';

const EDIT_COMMAND = 'settings-persona-edit';
const MODAL_ID = `${EDIT_COMMAND}:persona`;
const PERSONA_INPUT_ID = 'persona';

const showData = adminCommand('settings-persona-show', 'ボットのキャラクター設定を表示します');
const editData = adminCommand(EDIT_COMMAND, 'ボットのキャラクター設定を編集します');
const resetData = adminCommand(
  'settings-persona-reset',
  'ボットのキャラクター設定をデフォルトに戻します',
);

export const settingsPersonaCommandData = [showData, editData, resetData];

/**
 * Creates the commands that show, edit and reset the bot's character for the server.
 * @param persona - Character settings of each guild
 */
export function createSettingsPersonaCommands(persona: PersonaSettings): SlashCommand[] {
  return [
    {
      data: showData,
      async execute(interaction) {
        if (!interaction.inCachedGuild()) return;
        const embed = new EmbedBuilder()
          .setColor(EMBED_COLOR)
          .setTitle('キャラクター設定')
          .setDescription(
            persona.get(interaction.guildId) ??
              '未設定です（デフォルトのキャラクターで話します）。',
          );
        await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      },
    },
    {
      data: editData,
      // Opens an editor prefilled with the current setting; the submission is saved in handleModal
      async execute(interaction) {
        if (!interaction.inCachedGuild()) return;
        const input = new TextInputBuilder()
          .setCustomId(PERSONA_INPUT_ID)
          .setStyle(TextInputStyle.Paragraph)
          .setMaxLength(persona.maxLength)
          .setRequired(true)
          .setPlaceholder('名前・性格・口調・一人称・話し方などを設定できます。');
        const current = persona.get(interaction.guildId);
        if (current) input.setValue(current);

        await interaction.showModal(
          new ModalBuilder()
            .setCustomId(MODAL_ID)
            .setTitle('キャラクター設定')
            .addLabelComponents(
              new LabelBuilder()
                .setLabel('キャラクター設定')
                .setDescription('名前・性格・口調・一人称・話し方のクセなど')
                .setTextInputComponent(input),
            ),
        );
      },
      async handleModal(interaction) {
        if (interaction.customId !== MODAL_ID || !interaction.inCachedGuild()) return;
        persona.set(interaction.guildId, interaction.fields.getTextInputValue(PERSONA_INPUT_ID));
        await interaction.reply({
          content: 'キャラクター設定を更新しました。',
          flags: MessageFlags.Ephemeral,
        });
      },
    },
    {
      data: resetData,
      async execute(interaction) {
        if (!interaction.inCachedGuild()) return;
        persona.reset(interaction.guildId);
        await interaction.reply({
          content: 'キャラクター設定をデフォルトに戻しました。',
          flags: MessageFlags.Ephemeral,
        });
      },
    },
  ];
}

import {
  ChannelType,
  InteractionContextType,
  LabelBuilder,
  MessageFlags,
  ModalBuilder,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
  ThreadAutoArchiveDuration,
} from 'discord.js';

import type { TalkService } from '../../features/talk/talkService';
import { logger } from '../../logger';
import { splitMessage, withTyping } from '../messaging';
import type { SlashCommand } from '../types';

const MODAL_ID = 'talk:question';
const QUESTION_INPUT_ID = 'question';
const MAX_QUESTION_LENGTH = 1500;
const MAX_THREAD_NAME_LENGTH = 30;

/**
 * Builds a thread name from the question's first line.
 * @param question - Question text
 */
function toThreadName(question: string): string {
  const firstLine = question.split('\n').find((line) => line.trim() !== '') ?? '質問';
  const name = firstLine.trim();
  return name.length > MAX_THREAD_NAME_LENGTH
    ? `${name.slice(0, MAX_THREAD_NAME_LENGTH - 1)}…`
    : name;
}

export const talkCommandData = new SlashCommandBuilder()
  .setName('talk')
  .setDescription('テキストを送ってスレッドで会話を始めます')
  .setContexts(InteractionContextType.Guild);

/**
 * Creates the /talk command, which opens a modal and starts a thread with the question.
 * @param talk - Service that answers inside talk threads
 */
export function createTalkCommand(talk: TalkService): SlashCommand {
  return {
    data: talkCommandData,

    async execute(interaction) {
      if (interaction.channel?.type !== ChannelType.GuildText) {
        await interaction.reply({
          content: 'このコマンドはテキストチャンネルで使ってください。',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      const modal = new ModalBuilder()
        .setCustomId(MODAL_ID)
        .setTitle('会話する')
        .addLabelComponents(
          new LabelBuilder()
            .setLabel('何を話しますか？')
            .setTextInputComponent(
              new TextInputBuilder()
                .setCustomId(QUESTION_INPUT_ID)
                .setStyle(TextInputStyle.Paragraph)
                .setRequired(true)
                .setMaxLength(MAX_QUESTION_LENGTH),
            ),
        );
      await interaction.showModal(modal);
    },

    async handleModal(interaction) {
      if (interaction.customId !== MODAL_ID) return;

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const channel = interaction.channel;
      if (channel?.type !== ChannelType.GuildText) {
        await interaction.editReply('このコマンドはテキストチャンネルで使ってください。');
        return;
      }

      const question = interaction.fields.getTextInputValue(QUESTION_INPUT_ID).trim();
      if (!question) {
        await interaction.editReply('質問文を入力してください。');
        return;
      }

      const thread = await channel.threads.create({
        name: toThreadName(question),
        type: ChannelType.PublicThread,
        autoArchiveDuration: ThreadAutoArchiveDuration.OneDay,
        reason: `/talk by ${interaction.user.id}`,
      });

      // Mentioning the author adds them to the thread
      for (const chunk of splitMessage(`${interaction.user} さんの質問:\n>>> ${question}`)) {
        await thread.send({ content: chunk, allowedMentions: { users: [interaction.user.id] } });
      }
      // Removed only now, so that a failure above can still be reported through this reply
      await interaction.deleteReply();

      try {
        const answer = await withTyping(thread, () =>
          talk.start({
            guildId: thread.guildId,
            authorId: interaction.user.id,
            threadId: thread.id,
            ownerId: interaction.user.id,
            authorName: interaction.user.displayName,
            content: question,
          }),
        );
        for (const chunk of splitMessage(answer)) {
          await thread.send({ content: chunk, allowedMentions: { parse: [] } });
        }
      } catch (error) {
        logger.error('talk.start_failed', { threadId: thread.id, error });
        await thread.send('回答の生成に失敗しました。このスレッドで質問をもう一度送ってください。');
      }
    },
  };
}

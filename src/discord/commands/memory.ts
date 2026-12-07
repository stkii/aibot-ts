import {
  type AutocompleteInteraction,
  type ChatInputCommandInteraction,
  EmbedBuilder,
  InteractionContextType,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';

import type { UserMemories } from '../../features/memory/userMemories';
import type { SlashCommand } from '../types';
import { confirm, dateTag, EMBED_COLOR, truncate } from '../ui';

const PAGE_SIZE = 15;
/* Discord accepts at most 25 autocomplete choices of up to 100 characters each. */
const MAX_CHOICES = 25;
const MAX_CHOICE_LENGTH = 100;

const memoryListData = new SlashCommandBuilder()
  .setName('memory-list')
  .setDescription('ボットがあなたについて覚えていることを表示します')
  .setContexts(InteractionContextType.Guild)
  .addIntegerOption((opt) => opt.setName('page').setDescription('ページ番号').setMinValue(1));

const memoryForgetData = new SlashCommandBuilder()
  .setName('memory-forget')
  .setDescription('あなたについての記憶を1件削除します')
  .setContexts(InteractionContextType.Guild)
  .addIntegerOption((opt) =>
    opt.setName('id').setDescription('削除する記憶').setRequired(true).setAutocomplete(true),
  );

const memoryForgetAllData = new SlashCommandBuilder()
  .setName('memory-forget-all')
  .setDescription('あなたについての記憶と発言履歴をすべて削除します')
  .setContexts(InteractionContextType.Guild);

export const memoryCommandData = [memoryListData, memoryForgetData, memoryForgetAllData];

/**
 * Creates the /memory-list, /memory-forget and /memory-forget-all commands, which let
 * users see and delete what the bot remembers about them. Shared memories are neither
 * shown nor deleted.
 * @param memories - Memories users can see and delete about themselves
 */
export function createMemoryCommands(memories: UserMemories): SlashCommand[] {
  /** Shows the memories about the invoking user, one page at a time. */
  async function list(interaction: ChatInputCommandInteraction<'cached'>): Promise<void> {
    const total = memories.count(interaction.guildId, interaction.user.id);
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(interaction.options.getInteger('page') ?? 1, pages);
    const items = memories.list(interaction.guildId, interaction.user.id, {
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    });

    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle('あなたについての記憶')
      .setDescription(
        items.length > 0
          ? items
              .map((m) => `\`#${m.id}\` ${truncate(m.content, 200)}（${dateTag(m.updatedAt)}）`)
              .join('\n')
          : 'まだ何も覚えていません。',
      )
      .setFooter({ text: `${page} / ${pages} ページ ・ 全${total}件` });

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  }

  /** Deletes one memory about the invoking user. */
  async function forgetOne(interaction: ChatInputCommandInteraction<'cached'>): Promise<void> {
    const id = interaction.options.getInteger('id', true);
    const deleted = memories.forget(interaction.guildId, interaction.user.id, id);
    await interaction.reply({
      content: deleted ? `記憶 #${id} を削除しました。` : `記憶 #${id} は見つかりませんでした。`,
      flags: MessageFlags.Ephemeral,
    });
  }

  /** Deletes every memory about the invoking user and their message history after confirmation. */
  async function forgetAll(interaction: ChatInputCommandInteraction<'cached'>): Promise<void> {
    const total = memories.countAll(interaction.guildId, interaction.user.id);
    if (total.memories === 0 && total.messages === 0) {
      await interaction.reply({
        content: '削除する記憶や発言履歴はありません。',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const button = await confirm(
      interaction,
      `あなたについての記憶 ${total.memories} 件と発言履歴 ${total.messages} 件をすべて削除します（\`/talk\` のスレッドでの発言は残ります）。元に戻せませんがよろしいですか？`,
    );
    if (!button) return;

    const deleted = memories.forgetAll(interaction.guildId, interaction.user.id);
    await button.update({
      content: `記憶 ${deleted.memories} 件と発言履歴 ${deleted.messages} 件を削除しました。`,
      components: [],
    });
  }

  /** Suggests the invoking user's memories matching what they typed. */
  async function suggestMemories(interaction: AutocompleteInteraction): Promise<void> {
    if (!interaction.inCachedGuild()) return;
    const items = memories.list(interaction.guildId, interaction.user.id, {
      limit: MAX_CHOICES,
      offset: 0,
      contains: String(interaction.options.getFocused()),
    });
    await interaction.respond(
      items.map((m) => ({
        name: truncate(`#${m.id} ${m.content}`, MAX_CHOICE_LENGTH),
        value: m.id,
      })),
    );
  }

  return [
    {
      data: memoryListData,
      async execute(interaction) {
        if (interaction.inCachedGuild()) await list(interaction);
      },
    },
    {
      data: memoryForgetData,
      async execute(interaction) {
        if (interaction.inCachedGuild()) await forgetOne(interaction);
      },
      autocomplete: suggestMemories,
    },
    {
      data: memoryForgetAllData,
      async execute(interaction) {
        if (interaction.inCachedGuild()) await forgetAll(interaction);
      },
    },
  ];
}

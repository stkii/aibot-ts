import {
  type AutocompleteInteraction,
  type ChatInputCommandInteraction,
  EmbedBuilder,
  MessageFlags,
} from 'discord.js';

import type { GuildMemories } from '../../features/memory/guildMemories';
import type { SlashCommand } from '../types';
import { confirm, dateTag, EMBED_COLOR, truncate } from '../ui';
import { adminCommand } from './adminCommand';

const PAGE_SIZE = 15;
const MAX_MEMORY_LENGTH = 500;
/* Discord accepts at most 25 autocomplete choices of up to 100 characters each. */
const MAX_CHOICES = 25;
const MAX_CHOICE_LENGTH = 100;

const listData = adminCommand('settings-memory-list', 'サーバーの記憶を一覧表示します')
  .addUserOption((opt) => opt.setName('user').setDescription('このユーザーについての記憶だけ表示'))
  .addIntegerOption((opt) => opt.setName('page').setDescription('ページ番号').setMinValue(1));

const addData = adminCommand(
  'settings-memory-add',
  'サーバー共通の記憶を追加します',
).addStringOption((opt) =>
  opt
    .setName('content')
    .setDescription('全員への返事に使われる内容')
    .setRequired(true)
    .setMaxLength(MAX_MEMORY_LENGTH),
);

const deleteData = adminCommand(
  'settings-memory-delete',
  'サーバーの記憶を1件削除します',
).addIntegerOption((opt) =>
  opt.setName('id').setDescription('削除する記憶').setRequired(true).setAutocomplete(true),
);

const purgeData = adminCommand(
  'settings-memory-purge',
  'ユーザーについての記憶と発言履歴をすべて削除します',
).addUserOption((opt) => opt.setName('user').setDescription('ユーザー').setRequired(true));

export const settingsMemoryCommandData = [listData, addData, deleteData, purgeData];

type GuildCommandInteraction = ChatInputCommandInteraction<'cached'>;

/**
 * Creates the commands that let server administrators manage every memory in the server,
 * including the shared ones and those about any user, and add shared ones.
 * @param memories - Every memory in each guild
 */
export function createSettingsMemoryCommands(memories: GuildMemories): SlashCommand[] {
  /** Shows the guild's memories, or those about one user, one page at a time. */
  async function list(interaction: GuildCommandInteraction): Promise<void> {
    const user = interaction.options.getUser('user');
    const total = memories.count(interaction.guildId, user?.id);
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(interaction.options.getInteger('page') ?? 1, pages);
    const items = memories.list(interaction.guildId, {
      aboutUserId: user?.id,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    });

    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle(user ? `${user.displayName} についての記憶` : 'サーバーの記憶')
      .setDescription(
        items.length > 0
          ? items
              .map((m) => {
                const about = m.aboutUserId ? `<@${m.aboutUserId}>` : '（全体）';
                return `\`#${m.id}\` ${about} ${truncate(m.content, 150)}（${dateTag(m.updatedAt)}）`;
              })
              .join('\n')
          : '記憶はありません。',
      )
      .setFooter({ text: `${page} / ${pages} ページ ・ 全${total}件` });
    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  }

  /** Adds a memory shared by the whole guild. */
  async function add(interaction: GuildCommandInteraction): Promise<void> {
    const content = interaction.options.getString('content', true).trim();
    if (!content) {
      await interaction.reply({
        content: '内容を入力してください。',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    // Computing the embedding can take longer than Discord waits for a reply
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const { id, updated } = await memories.addShared(
      interaction.guildId,
      content,
      interaction.user.id,
    );
    await interaction.editReply(
      updated
        ? `よく似た共通の記憶 #${id} があったため、今回の内容で上書きしました。`
        : `共通の記憶 #${id} を追加しました。`,
    );
  }

  /** Deletes any one memory in the guild. */
  async function deleteOne(interaction: GuildCommandInteraction): Promise<void> {
    const id = interaction.options.getInteger('id', true);
    const deleted = memories.forget(interaction.guildId, id);
    await interaction.reply({
      content: deleted ? `記憶 #${id} を削除しました。` : `記憶 #${id} は見つかりませんでした。`,
      flags: MessageFlags.Ephemeral,
    });
  }

  /** Deletes every memory about a user and their message history after confirmation. */
  async function purge(interaction: GuildCommandInteraction): Promise<void> {
    const user = interaction.options.getUser('user', true);
    const total = memories.countAllAbout(interaction.guildId, user.id);
    if (total.memories === 0 && total.messages === 0) {
      await interaction.reply({
        content: `${user} についての記憶や発言履歴はありません。`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const button = await confirm(
      interaction,
      `${user} についての記憶 ${total.memories} 件と発言履歴 ${total.messages} 件をすべて削除します（\`/talk\` のスレッドでの発言は残ります）。元に戻せませんがよろしいですか？`,
    );
    if (!button) return;

    const deleted = memories.forgetAllAbout(interaction.guildId, user.id);
    await button.update({
      content: `記憶 ${deleted.memories} 件と発言履歴 ${deleted.messages} 件を削除しました。`,
      components: [],
    });
  }

  /** Suggests memories in the guild matching what was typed. */
  async function suggestMemories(interaction: AutocompleteInteraction): Promise<void> {
    if (!interaction.inCachedGuild()) return;
    const items = memories.list(interaction.guildId, {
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
      data: listData,
      async execute(interaction) {
        if (interaction.inCachedGuild()) await list(interaction);
      },
    },
    {
      data: addData,
      async execute(interaction) {
        if (interaction.inCachedGuild()) await add(interaction);
      },
    },
    {
      data: deleteData,
      async execute(interaction) {
        if (interaction.inCachedGuild()) await deleteOne(interaction);
      },
      autocomplete: suggestMemories,
    },
    {
      data: purgeData,
      async execute(interaction) {
        if (interaction.inCachedGuild()) await purge(interaction);
      },
    },
  ];
}

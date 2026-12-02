import { type Client, Events, type Message } from 'discord.js';

import type { ChatService } from '../../features/chat/chatService';
import type { ChannelAccess } from '../../features/settings/channelSettings';
import type { TalkService } from '../../features/talk/talkService';
import { logger } from '../../logger';
import { splitMessage, withTyping } from '../messaging';

export interface MessageCreateDeps {
  /** The only guild the bot responds in. */
  guildId: string;
  chat: ChatService;
  talk: TalkService;
  /** Where mentions are answered. Talk threads are always answered. */
  channels: ChannelAccess;
}

/**
 * Removes mentions of the bot from the message text.
 * @param content - Raw message content
 * @param botId - The bot's user ID
 */
function stripBotMention(content: string, botId: string): string {
  return content.replaceAll(new RegExp(`<@!?${botId}>`, 'g'), '').trim();
}

/**
 * Sends a reply, splitting it across messages when it is too long.
 * @param message - Message being replied to
 * @param text - Reply text
 */
async function sendReply(message: Message<true>, text: string): Promise<void> {
  const [first, ...rest] = splitMessage(text);
  if (!first) return;
  const allowedMentions = { parse: [], repliedUser: true } as const;
  await message.reply({ content: first, allowedMentions });
  for (const chunk of rest) {
    await message.channel.send({ content: chunk, allowedMentions: { parse: [] } });
  }
}

async function handleMessage(message: Message, deps: MessageCreateDeps): Promise<void> {
  if (message.author.bot || !message.inGuild()) return;
  if (message.guildId !== deps.guildId) return;

  const botUser = message.client.user;
  const authorName = message.member?.displayName ?? message.author.displayName;

  // Talk threads come first so a mention inside one isn't answered twice
  if (message.channel.isThread() && deps.talk.isTalkThread(message.channelId)) {
    const content = stripBotMention(message.content, botUser.id);
    if (!content) return;
    const answer = await withTyping(message.channel, () =>
      deps.talk.ask({
        guildId: message.guildId,
        threadId: message.channelId,
        authorId: message.author.id,
        authorName,
        content,
      }),
    );
    await sendReply(message, answer);
    return;
  }

  const mentioned = message.mentions.has(botUser, {
    ignoreEveryone: true,
    ignoreRoles: true,
    ignoreRepliedUser: true,
  });
  if (!mentioned) return;

  const parentId = message.channel.isThread() ? message.channel.parentId : null;
  if (!deps.channels.isEnabled(message.guildId, message.channelId, parentId)) return;

  const content = stripBotMention(message.content, botUser.id);
  if (!content) {
    await sendReply(message, 'メンションと一緒にメッセージを送ってね。');
    return;
  }
  const answer = await withTyping(message.channel, () =>
    deps.chat.reply({
      guildId: message.guildId,
      userId: message.author.id,
      userName: authorName,
      botName: botUser.displayName,
      content,
    }),
  );
  await sendReply(message, answer);
}

/**
 * Answers in talk threads and replies to mentions everywhere else.
 * @param client - Discord client
 * @param deps - Allowed guild and the services to delegate to
 */
export function registerMessageCreate(client: Client, deps: MessageCreateDeps): void {
  client.on(Events.MessageCreate, async (message) => {
    try {
      await handleMessage(message, deps);
    } catch (error) {
      logger.error('message.failed', {
        messageId: message.id,
        channelId: message.channelId,
        error,
      });
      await message
        .reply('返答の生成に失敗しました。時間をおいてもう一度お試しください。')
        .catch(() => {});
    }
  });
}

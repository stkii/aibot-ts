import type { Client } from 'discord.js';

import type { ChatService } from '../../features/chat/chatService';
import type { ChannelAccess } from '../../features/settings/channelSettings';
import type { TalkService } from '../../features/talk/talkService';
import type { SlashCommand } from '../types';
import { registerGuildRestriction } from './guildRestriction';
import { registerInteractionCreate } from './interactionCreate';
import { registerMessageCreate } from './messageCreate';

export interface EventDeps {
  /** The only guild the bot works in. */
  guildId: string;
  /** Slash commands keyed by command name. */
  commands: ReadonlyMap<string, SlashCommand>;
  chat: ChatService;
  talk: TalkService;
  channels: ChannelAccess;
}

/**
 * Attaches every event handler to the client.
 * @param client - Discord client
 * @param deps - Settings and services the handlers depend on
 */
export function registerEvents(client: Client, deps: EventDeps): void {
  registerGuildRestriction(client, deps.guildId);
  registerInteractionCreate(client, deps);
  registerMessageCreate(client, deps);
}

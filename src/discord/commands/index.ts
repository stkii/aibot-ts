import type { GuildMemories } from '../../features/memory/guildMemories';
import type { UserMemories } from '../../features/memory/userMemories';
import type { ChannelSettings } from '../../features/settings/channelSettings';
import type { PersonaSettings } from '../../features/settings/personaSettings';
import type { TalkService } from '../../features/talk/talkService';
import type { UsageReports } from '../../features/usage/usageReports';
import type { SlashCommand, SlashCommandData } from '../types';
import { createMemoryCommands, memoryCommandData } from './memory';
import { createSettingsChannelsCommands, settingsChannelsCommandData } from './settingsChannels';
import { createSettingsMemoryCommands, settingsMemoryCommandData } from './settingsMemory';
import { createSettingsPersonaCommands, settingsPersonaCommandData } from './settingsPersona';
import { createTalkCommand, talkCommandData } from './talk';
import { createUsageCommands, usageCommandData } from './usage';

/** Definitions of every slash command, used to register them with Discord. */
export const commandData: SlashCommandData[] = [
  talkCommandData,
  ...memoryCommandData,
  ...settingsPersonaCommandData,
  ...settingsChannelsCommandData,
  ...settingsMemoryCommandData,
  ...usageCommandData,
];

export interface CommandDeps {
  talk: TalkService;
  userMemories: UserMemories;
  guildMemories: GuildMemories;
  persona: PersonaSettings;
  channels: ChannelSettings;
  usageReports: UsageReports;
}

/**
 * Creates every slash command with the services they delegate to.
 * @param deps - Services the commands depend on
 */
export function createCommands(deps: CommandDeps): SlashCommand[] {
  return [
    createTalkCommand(deps.talk),
    ...createMemoryCommands(deps.userMemories),
    ...createSettingsPersonaCommands(deps.persona),
    ...createSettingsChannelsCommands(deps.channels),
    ...createSettingsMemoryCommands(deps.guildMemories),
    ...createUsageCommands(deps.usageReports),
  ];
}

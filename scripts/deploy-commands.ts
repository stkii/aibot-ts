import { REST, type RESTGetCurrentApplicationResult, Routes } from 'discord.js';

import { loadDiscordConfig } from '../src/config';
import { commandData } from '../src/discord/commands';

/**
 * Registers slash commands with Discord to the server set in DISCORD_GUILD_ID.
 * Commands are never registered globally, so other servers can't see them.
 */
const discord = loadDiscordConfig();
const body = commandData.map((data) => data.toJSON());
const rest = new REST().setToken(discord.token);
const app = (await rest.get(Routes.currentApplication())) as RESTGetCurrentApplicationResult;

await rest.put(Routes.applicationGuildCommands(app.id, discord.guildId), { body });

console.log(`[INFO] Registered ${body.length} commands to guild ${discord.guildId}`);

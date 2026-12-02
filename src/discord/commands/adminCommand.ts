import { InteractionContextType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';

/**
 * Starts a command definition that only members with Manage Server can see and use
 * by default. Server administrators can change who may use it in the server settings.
 * @param name - Command name
 * @param description - Command description
 */
export function adminCommand(name: string, description: string): SlashCommandBuilder {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
}

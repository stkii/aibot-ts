import { type Client, Events, type Guild } from 'discord.js';

import { logger } from '../../logger';

/**
 * Keeps the bot in the allowed guild only, leaving any other guild it is in or joins.
 * @param client - Discord client
 * @param guildId - The only guild the bot may stay in
 */
export function registerGuildRestriction(client: Client, guildId: string): void {
  const leaveIfNotAllowed = async (guild: Guild): Promise<void> => {
    if (guild.id === guildId) return;
    try {
      await guild.leave();
      logger.warn('guild.left', { guildId: guild.id });
    } catch (error) {
      logger.error('guild.leave_failed', { guildId: guild.id, error });
    }
  };

  client.once(Events.ClientReady, async (ready) => {
    logger.info('client.ready', { userId: ready.user.id });
    await Promise.all(ready.guilds.cache.map(leaveIfNotAllowed));
  });
  client.on(Events.GuildCreate, leaveIfNotAllowed);
}

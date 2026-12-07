/* Discord user IDs (snowflakes) written in memory text, e.g. inside <@123...>. */
const USER_ID_PATTERN = /\d{17,20}/g;

/**
 * Checks whether a memory the speaker wants to save names someone else by user ID.
 * People written by name are not detected.
 * @param speakerId - User who is talking to the bot
 * @param content - Memory text
 */
export function mentionsOtherUser(speakerId: string, content: string): boolean {
  const namedIds: string[] = content.match(USER_ID_PATTERN) ?? [];
  return namedIds.some((id) => id !== speakerId);
}

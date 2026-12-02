/* Discord user IDs (snowflakes) written in memory text, e.g. inside <@123...>. */
const USER_ID_PATTERN = /\d{17,20}/g;

export type MemorySubjectDecision =
  | { allowed: true; aboutUserId: string | null }
  | { allowed: false };

/**
 * Decides who a memory the speaker wants to save is about.
 * Memories are per user: only the speaker may be the subject, nobody else may be
 * named in the text, and anything naming the speaker belongs to them rather than
 * to the shared pool.
 * @param speakerId - User who is talking to the bot
 * @param requestedAboutUserId - Subject the agent asked for; null means shared
 * @param content - Memory text
 */
export function decideMemorySubject(
  speakerId: string,
  requestedAboutUserId: string | null,
  content: string,
): MemorySubjectDecision {
  const namedIds: string[] = content.match(USER_ID_PATTERN) ?? [];
  if (requestedAboutUserId !== null && requestedAboutUserId !== speakerId) {
    return { allowed: false };
  }
  if (namedIds.some((id) => id !== speakerId)) return { allowed: false };

  const namesSpeaker = namedIds.includes(speakerId);
  return { allowed: true, aboutUserId: requestedAboutUserId ?? (namesSpeaker ? speakerId : null) };
}

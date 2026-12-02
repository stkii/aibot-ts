import type { SendableChannels } from 'discord.js';

const MAX_MESSAGE_LENGTH = 2000;
const TYPING_INTERVAL_MS = 8000;

/**
 * Splits text into chunks that fit in a Discord message, preferring line breaks.
 * @param text - Text to split
 * @returns Chunks of at most 2000 characters
 */
export function splitMessage(text: string): string[] {
  const chunks: string[] = [];
  let rest = text;
  while (rest.length > MAX_MESSAGE_LENGTH) {
    const newline = rest.lastIndexOf('\n', MAX_MESSAGE_LENGTH);
    const cut = newline > 0 ? newline : MAX_MESSAGE_LENGTH;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^\n/, '');
  }
  if (rest.length > 0) chunks.push(rest);
  return chunks;
}

/**
 * Shows the typing indicator until the task settles.
 * Discord clears the indicator after about 10 seconds, so it is refreshed periodically.
 * @param channel - Channel to show the indicator in
 * @param task - Work to run while typing
 * @returns The task's result
 */
export async function withTyping<T>(channel: SendableChannels, task: () => Promise<T>): Promise<T> {
  const sendTyping = () => channel.sendTyping().catch(() => {});
  void sendTyping();
  const timer = setInterval(sendTyping, TYPING_INTERVAL_MS);
  try {
    return await task();
  } finally {
    clearInterval(timer);
  }
}

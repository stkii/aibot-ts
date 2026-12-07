import { type RunContext, type Tool, tool } from '@openai/agents';
import { z } from 'zod';

import { logger } from '../../logger';
import type { MemoryStore } from '../memory/memoryStore';
import { mentionsOtherUser } from '../memory/memorySubject';
import type { ChatContext } from './chatContext';
import { formatMemories } from './chatPrompts';

/* Number of memories search_memory returns. */
const SEARCH_LIMIT = 10;

function requireContext(runContext: RunContext<ChatContext> | undefined): ChatContext {
  if (!runContext) throw new Error('Missing chat context');
  return runContext.context;
}

/**
 * Builds the tools the chat agents use to save and search long-term memories.
 * A conversation can only save memories about the speaker, can only read those and the
 * shared ones, and cannot delete anything: deletion is left to slash commands.
 * @param memories - Long-term memory store
 */
export function createMemoryTools(memories: MemoryStore): Tool<ChatContext>[] {
  const saveMemory = tool({
    name: 'save_memory',
    description:
      'Store a durable fact in long-term memory. Near-duplicate memories are overwritten automatically.',
    parameters: z.object({
      content: z
        .string()
        .describe(
          'A single self-contained fact about the user you are talking to, referring to them only as <@userId>, e.g. "<@123> は猫を飼っている". Never include other users.',
        ),
    }),
    async execute({ content }, runContext?: RunContext<ChatContext>) {
      const ctx = requireContext(runContext);
      if (mentionsOtherUser(ctx.userId, content)) {
        logger.warn('memory.cross_user_blocked', {
          requestId: ctx.requestId,
          guildId: ctx.guildId,
          userId: ctx.userId,
        });
        return `Not saved: memories may only be about the user you are talking to (${ctx.userId}). Do not save facts about other users.`;
      }

      // The subject is fixed here so the model can't write to the shared memories
      const { id, updated } = await memories.remember({
        guildId: ctx.guildId,
        aboutUserId: ctx.userId,
        content,
        savedBy: ctx.userId,
      });
      return updated ? `Updated memory #${id}` : `Saved memory #${id}`;
    },
  });

  const searchMemory = tool({
    name: 'search_memory',
    description:
      "Search long-term memory for facts related to a query. Returns only the current user's memories and shared ones.",
    parameters: z.object({
      query: z.string().describe('What to look for'),
    }),
    async execute({ query }, runContext?: RunContext<ChatContext>) {
      const ctx = requireContext(runContext);
      const results = await memories.recall(ctx.guildId, ctx.userId, query, SEARCH_LIMIT);
      return results.length > 0 ? formatMemories(results) : 'No related memories found.';
    },
  });

  return [saveMemory, searchMemory];
}

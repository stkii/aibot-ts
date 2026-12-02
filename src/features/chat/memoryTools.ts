import { type RunContext, type Tool, tool } from '@openai/agents';
import { z } from 'zod';

import { logger } from '../../logger';
import type { MemoryStore } from '../memory/memoryStore';
import { decideMemorySubject } from '../memory/memorySubject';
import type { ChatContext } from './chatContext';
import { formatMemories } from './chatPrompts';

/* Number of memories search_memory returns. */
const SEARCH_LIMIT = 10;

function requireContext(runContext: RunContext<ChatContext> | undefined): ChatContext {
  if (!runContext) throw new Error('Missing chat context');
  return runContext.context;
}

/**
 * Builds the tools the chat agents use to save, search and delete long-term memories.
 * Each user can only reach the memories about them and the shared ones.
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
      about_user_id: z
        .string()
        .nullable()
        .describe(
          'Discord ID of the user you are talking to. Use null only for facts about no one in particular (e.g. server rules).',
        ),
    }),
    async execute({ content, about_user_id }, runContext?: RunContext<ChatContext>) {
      const ctx = requireContext(runContext);
      const decision = decideMemorySubject(ctx.userId, about_user_id, content);
      if (!decision.allowed) {
        logger.warn('memory.cross_user_blocked', {
          requestId: ctx.requestId,
          guildId: ctx.guildId,
          userId: ctx.userId,
          aboutUserId: about_user_id,
        });
        return `Not saved: memories may only be about the user you are talking to (${ctx.userId}). Do not save facts about other users.`;
      }

      const { id, updated } = await memories.remember({
        guildId: ctx.guildId,
        aboutUserId: decision.aboutUserId,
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

  const forgetMemory = tool({
    name: 'forget_memory',
    description:
      "Delete a memory by its ID (the number after #). Only the current user's own and shared memories can be deleted.",
    parameters: z.object({
      id: z.number().int(),
    }),
    async execute({ id }, runContext?: RunContext<ChatContext>) {
      const ctx = requireContext(runContext);
      return memories.forget(ctx.guildId, ctx.userId, id)
        ? `Deleted memory #${id}`
        : `Memory #${id} not found`;
    },
  });

  return [saveMemory, searchMemory, forgetMemory];
}

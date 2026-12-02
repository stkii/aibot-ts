import type { Agent } from '@openai/agents';

import { createAgentTeam } from '../agents/team';
import type { MemoryStore } from '../memory/memoryStore';
import type { ChatContext } from './chatContext';
import { chatInstructionsFor } from './chatPrompts';
import { createMemoryTools } from './memoryTools';

/**
 * Builds the chat agent team with long-term memory tools.
 * @param options.memories - Long-term memory store
 * @param options.model - Model name; the SDK default is used when omitted
 * @returns The entry agent
 */
export function createChatAgent(options: {
  memories: MemoryStore;
  model?: string | undefined;
}): Agent<ChatContext> {
  return createAgentTeam<ChatContext>({
    name: 'Chat',
    instructionsFor: chatInstructionsFor,
    tools: createMemoryTools(options.memories),
    model: options.model,
  });
}

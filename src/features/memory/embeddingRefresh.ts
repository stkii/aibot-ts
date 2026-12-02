import type { Memory, MemoryDao } from '../../db/dao';
import type { Embedder } from '../../embedder';
import type { UsageRecorder } from '../usage/usageRecorder';

/* Texts sent per embeddings API call; the API accepts at most 2048. */
const DEFAULT_BATCH_SIZE = 100;

function groupByGuild(memories: Memory[]): Map<string, Memory[]> {
  const groups = new Map<string, Memory[]>();
  for (const memory of memories) {
    const group = groups.get(memory.guildId) ?? [];
    group.push(memory);
    groups.set(memory.guildId, group);
  }
  return groups;
}

/**
 * Computes embeddings for memories that have none or were embedded with another
 * model, e.g. after EMBEDDING_MODEL changed. Until this runs, such memories are not recalled.
 * Memories are embedded per guild so each guild's usage is recorded separately.
 * @param deps.memories - Where memories are stored
 * @param deps.embedder - Embedder whose model the vectors must come from
 * @param deps.usage - Where the tokens used are recorded
 * @param deps.batchSize - Memories read per batch
 * @returns How many memories were updated
 */
export async function refreshStaleEmbeddings(deps: {
  memories: MemoryDao;
  embedder: Embedder;
  usage: UsageRecorder;
  batchSize?: number;
}): Promise<number> {
  const batchSize = deps.batchSize ?? DEFAULT_BATCH_SIZE;
  const embeddingModel = deps.embedder.model;
  let refreshed = 0;

  for (;;) {
    const stale = deps.memories.listStale(embeddingModel, batchSize);
    if (stale.length === 0) return refreshed;

    for (const [guildId, memories] of groupByGuild(stale)) {
      const { vectors, inputTokens } = await deps.embedder.embed(memories.map((m) => m.content));
      deps.usage.record({ guildId, userId: null, kind: 'embedding', inputTokens, outputTokens: 0 });
      memories.forEach((memory, i) => {
        const embedding = vectors[i];
        if (!embedding) throw new Error(`No embedding returned for memory #${memory.id}`);
        deps.memories.updateEmbedding(memory.id, { embedding, embeddingModel });
      });
    }
    refreshed += stale.length;
  }
}

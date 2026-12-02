import type { Memory, MemoryDao } from '../../db/dao';
import type { Embedder } from '../../embedder';
import type { UsageRecorder } from '../usage/usageRecorder';

export interface ScoredMemory extends Memory {
  /** Cosine similarity to the query, from -1 to 1. */
  score: number;
}

export interface MemoryToSave {
  guildId: string;
  /** User the memory is about, or null for a shared memory. */
  aboutUserId: string | null;
  content: string;
  /** User whose conversation led to saving it; the tokens used are counted for them. */
  savedBy: string;
}

/**
 * Long-term memory the chat agent reads and writes, with semantic recall.
 * A user sees the memories about them and the shared ones.
 */
export interface MemoryStore {
  /**
   * Finds the memories visible to the user that are most related to the query.
   * Only reads; memories without a vector from the current embedding model are skipped.
   * @returns Memories at or above the relevance threshold, most related first
   */
  recall(guildId: string, userId: string, query: string, limit: number): Promise<ScoredMemory[]>;
  /**
   * Saves a memory. A near-duplicate about the same user is overwritten instead.
   * @returns The memory's ID and whether an existing one was overwritten
   */
  remember(memory: MemoryToSave): Promise<{ id: number; updated: boolean }>;
  /** @returns Whether a memory visible to the user was deleted */
  forget(guildId: string, userId: string, id: number): boolean;
}

/* Memories below this similarity are treated as unrelated. */
const DEFAULT_MIN_SCORE = 0.3;
/* A new memory at or above this similarity to an existing one replaces it. */
const DEFAULT_DUPLICATE_THRESHOLD = 0.9;

function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  return normA === 0 || normB === 0 ? 0 : dot / Math.sqrt(normA * normB);
}

export function createMemoryStore(deps: {
  memories: MemoryDao;
  embedder: Embedder;
  usage: UsageRecorder;
  minScore?: number;
  duplicateThreshold?: number;
}): MemoryStore {
  const minScore = deps.minScore ?? DEFAULT_MIN_SCORE;
  const duplicateThreshold = deps.duplicateThreshold ?? DEFAULT_DUPLICATE_THRESHOLD;
  const { embedder } = deps;

  /** Embeds one text and records the tokens it used for the user. */
  async function embedOne(guildId: string, userId: string, text: string): Promise<Float32Array> {
    const { vectors, inputTokens } = await embedder.embed([text]);
    deps.usage.record({ guildId, userId, kind: 'embedding', inputTokens, outputTokens: 0 });
    const [vector] = vectors;
    if (!vector) throw new Error('The embeddings API returned no vector');
    return vector;
  }

  /**
   * Pairs memories with their vectors, skipping those without a vector from the
   * current model. Those are filled in by `refreshStaleEmbeddings` at startup.
   */
  function withCurrentEmbeddings(memories: Memory[]): [Memory, Float32Array][] {
    return memories.flatMap((m): [Memory, Float32Array][] =>
      m.embedding && m.embeddingModel === embedder.model ? [[m, m.embedding]] : [],
    );
  }

  return {
    async recall(guildId, userId, query, limit) {
      const candidates = withCurrentEmbeddings(deps.memories.listVisibleTo(guildId, userId));
      if (candidates.length === 0) return [];
      const queryVector = await embedOne(guildId, userId, query);

      return candidates
        .map(([memory, embedding]) => ({
          ...memory,
          score: cosineSimilarity(queryVector, embedding),
        }))
        .filter((m) => m.score >= minScore)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
    },

    async remember({ guildId, aboutUserId, content, savedBy }) {
      const embedding = await embedOne(guildId, savedBy, content);
      const memory = { content, embedding, embeddingModel: embedder.model, savedAt: new Date() };

      let closest: { id: number; score: number } | null = null;
      for (const [existing, vector] of withCurrentEmbeddings(
        deps.memories.listAbout(guildId, aboutUserId),
      )) {
        const score = cosineSimilarity(embedding, vector);
        if (!closest || score > closest.score) closest = { id: existing.id, score };
      }
      if (closest && closest.score >= duplicateThreshold) {
        deps.memories.update(closest.id, memory);
        return { id: closest.id, updated: true };
      }
      return { id: deps.memories.insert({ guildId, aboutUserId, ...memory }), updated: false };
    },

    forget: (guildId, userId, id) => deps.memories.deleteVisibleTo(guildId, userId, id),
  };
}

import OpenAI from 'openai';

export interface EmbeddingResult {
  /** One vector per text, in the same order. */
  vectors: Float32Array[];
  inputTokens: number;
}

/** Turns texts into vectors whose cosine similarity reflects how related they are. */
export interface Embedder {
  /** Model name, stored with each vector so vectors from other models are never compared. */
  readonly model: string;
  embed(texts: string[]): Promise<EmbeddingResult>;
}

/**
 * Creates an embedder backed by the OpenAI embeddings API.
 * @param options.apiKey - OpenAI API key
 * @param options.model - Embedding model name
 * @returns An Embedder implementation
 */
export function createOpenAiEmbedder(options: { apiKey: string; model: string }): Embedder {
  const client = new OpenAI({ apiKey: options.apiKey });

  return {
    model: options.model,
    async embed(texts) {
      if (texts.length === 0) return { vectors: [], inputTokens: 0 };
      const response = await client.embeddings.create({
        model: options.model,
        input: texts,
        encoding_format: 'float',
      });
      const vectors = new Array<Float32Array>(texts.length);
      for (const item of response.data) vectors[item.index] = Float32Array.from(item.embedding);
      if (vectors.some((v) => v === undefined)) {
        throw new Error('The embeddings API returned fewer vectors than inputs');
      }
      return { vectors, inputTokens: response.usage.prompt_tokens };
    },
  };
}

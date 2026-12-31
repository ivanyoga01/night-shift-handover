import { GoogleGenAI } from '@google/genai';
import type { ModelClient } from '../common/types.js';
import { logger } from '../logger.js';
import { GeminiClient, type CreateInteraction } from './gemini-client.js';

export const createModel = (env: NodeJS.ProcessEnv, onCall: () => void = () => {}): ModelClient => {
  const { GEMINI_API_KEY: apiKey, GEMINI_MODEL: model } = env;
  if (!apiKey || !model) {
    // Structured events still work without a model, so the service starts anyway.
    logger.warn('GEMINI_API_KEY or GEMINI_MODEL is not set; requests with free text will fail');
    return { extract: () => Promise.reject(new Error('The model is not configured')) };
  }
  const ai = new GoogleGenAI({ apiKey });
  const create: CreateInteraction = async (request, { signal }) => {
    onCall();
    // No automatic retries: each one counts against the daily quota, and the caller can retry.
    const { status, output_text } = await ai.interactions.create(request, { signal, maxRetries: 0 });
    return { status, output_text };
  };
  return new GeminiClient({ create, model, timeoutMs: Number(env.MODEL_TIMEOUT_MS ?? 30_000) });
};

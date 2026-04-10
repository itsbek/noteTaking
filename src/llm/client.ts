import { env } from '../utils/env';
import { logger } from '../utils/logger';
import type { LLMProvider } from './types';
import { AnthropicProvider } from './providers/anthropic';
import { OpenAICompatibleProvider } from './providers/openai';

let _provider: LLMProvider | null = null;

/**
 * Returns the singleton LLM provider configured via LLM_PROVIDER env var.
 * Supported values: "anthropic" | "openai"
 * For any OpenAI-compatible API (Ollama, Groq, etc.) use provider=openai + LLM_BASE_URL.
 */
export function getLLMProvider(): LLMProvider {
  if (_provider) return _provider;

  switch (env.LLM_PROVIDER) {
    case 'anthropic':
      _provider = new AnthropicProvider(env.LLM_API_KEY, env.LLM_MODEL);
      logger.info(`LLM provider: Anthropic (${env.LLM_MODEL})`);
      break;

    case 'openai':
      _provider = new OpenAICompatibleProvider(env.LLM_API_KEY, env.LLM_MODEL, env.LLM_BASE_URL);
      logger.info(`LLM provider: OpenAI-compatible (${env.LLM_MODEL}) @ ${env.LLM_BASE_URL}`);
      break;

    default:
      throw new Error(`Unknown LLM_PROVIDER: ${env.LLM_PROVIDER as string}`);
  }

  return _provider;
}

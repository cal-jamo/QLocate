import type { ILLMProvider } from '../core/interfaces.js';
import { Logger } from '../core/logger.js';
import { AnthropicProvider } from './providers/anthropic-provider.js';
import { OpenAIProvider } from './providers/openai-provider.js';
import { MockProvider } from './providers/mock-provider.js';

export type ProviderName = 'anthropic' | 'openai' | 'mock';

const PROVIDER_ENV_KEYS: Record<Exclude<ProviderName, 'mock'>, string> = {
  anthropic: 'ANTHROPIC_API_KEY',
  openai: 'OPENAI_API_KEY',
};

export function createLLMProvider(
  explicit: ProviderName | undefined,
  logger: Logger,
): ILLMProvider {
  if (explicit === 'mock') {
    logger.info('SYSTEM', 'Using mock LLM provider (--provider mock)');
    return new MockProvider();
  }

  if (explicit) {
    const envKey = PROVIDER_ENV_KEYS[explicit];
    const apiKey = process.env[envKey];
    if (!apiKey) {
      throw new Error(`--provider ${explicit} requires ${envKey} to be set`);
    }
    const provider = buildProvider(explicit, apiKey);
    logger.info('SYSTEM', `Using ${provider.name} (--provider ${explicit})`);
    return provider;
  }

  // Auto-detect: respect LLM_PROVIDER env var first, then scan for keys
  const envProvider = process.env.LLM_PROVIDER as ProviderName | undefined;
  if (envProvider && envProvider !== 'mock' && PROVIDER_ENV_KEYS[envProvider]) {
    const envKey = PROVIDER_ENV_KEYS[envProvider];
    const apiKey = process.env[envKey];
    if (apiKey) {
      const provider = buildProvider(envProvider, apiKey);
      logger.info('SYSTEM', `Using ${provider.name} (LLM_PROVIDER=${envProvider})`);
      return provider;
    }
  }

  for (const [name, envKey] of Object.entries(PROVIDER_ENV_KEYS)) {
    const apiKey = process.env[envKey];
    if (apiKey) {
      const provider = buildProvider(name as Exclude<ProviderName, 'mock'>, apiKey);
      logger.info('SYSTEM', `Using ${provider.name} (${envKey} detected)`);
      return provider;
    }
  }

  logger.warn('SYSTEM', 'No LLM API key found — falling back to mock provider');
  return new MockProvider();
}

function buildProvider(
  name: Exclude<ProviderName, 'mock'>,
  apiKey: string,
): ILLMProvider {
  switch (name) {
    case 'anthropic':
      return new AnthropicProvider(apiKey);
    case 'openai':
      return new OpenAIProvider(apiKey);
  }
}

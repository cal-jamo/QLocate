import Anthropic from '@anthropic-ai/sdk';
import type { ILLMProvider } from '../../core/interfaces.js';

export class AnthropicProvider implements ILLMProvider {
  readonly name = 'Anthropic (Claude Sonnet 4)';
  private readonly client: Anthropic;
  private readonly model: string;

  constructor(apiKey: string, model = 'claude-sonnet-4-20250514') {
    this.client = new Anthropic({ apiKey });
    this.model = model;
  }

  async complete(systemPrompt: string, userPrompt: string): Promise<string> {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 8192,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    });

    const textBlock = response.content.find((block) => block.type === 'text');
    if (!textBlock || textBlock.type !== 'text') {
      throw new Error('Anthropic returned no text content');
    }
    return textBlock.text;
  }
}

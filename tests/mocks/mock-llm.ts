import type { ILLMProvider } from '../../src/core/interfaces.js';

export class MockLLMProvider implements ILLMProvider {
  readonly name = 'mock';
  private responses: Map<string, string> = new Map();
  public calls: { system: string; user: string }[] = [];

  /** Pre-program a response for prompts containing a specific substring. */
  whenPromptContains(substring: string, response: string): this {
    this.responses.set(substring, response);
    return this;
  }

  /** Set a default response for any prompt that doesn't match a specific rule. */
  setDefault(response: string): this {
    this.responses.set('__default__', response);
    return this;
  }

  async complete(systemPrompt: string, userPrompt: string): Promise<string> {
    this.calls.push({ system: systemPrompt, user: userPrompt });

    for (const [key, response] of this.responses) {
      if (key === '__default__') continue;
      if (userPrompt.includes(key)) return response;
    }

    return this.responses.get('__default__') ?? '[]';
  }

  get callCount() {
    return this.calls.length;
  }

  reset() {
    this.calls = [];
    this.responses.clear();
  }
}

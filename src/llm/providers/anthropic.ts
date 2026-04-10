import Anthropic from '@anthropic-ai/sdk';
import type { LLMMessage, LLMProvider } from '../types';

export class AnthropicProvider implements LLMProvider {
  private client: Anthropic;
  private model: string;

  constructor(apiKey: string, model: string) {
    this.client = new Anthropic({ apiKey });
    this.model = model;
  }

  async chat(messages: LLMMessage[], systemPrompt: string, maxTokens = 1024): Promise<string> {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: maxTokens,
      system: systemPrompt,
      messages,
    });

    const block = response.content[0];
    if (block?.type !== 'text') throw new Error(`Unexpected Anthropic response type: ${block?.type}`);
    return block.text;
  }
}

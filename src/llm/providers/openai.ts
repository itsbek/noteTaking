import type { LLMMessage, LLMProvider } from '../types';

interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface OpenAIResponse {
  choices: Array<{ message: { content: string } }>;
}

/**
 * OpenAI-compatible provider.
 * Works with OpenAI, Ollama (http://localhost:11434/v1), Groq, Together, and any
 * other service that exposes the /v1/chat/completions endpoint.
 */
export class OpenAICompatibleProvider implements LLMProvider {
  private apiKey: string;
  private model: string;
  private baseUrl: string;

  constructor(apiKey: string, model: string, baseUrl = 'https://api.openai.com/v1') {
    this.apiKey = apiKey;
    this.model = model;
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async chat(messages: LLMMessage[], systemPrompt: string, maxTokens = 1024): Promise<string> {
    const body: { model: string; max_tokens: number; messages: OpenAIMessage[] } = {
      model: this.model,
      max_tokens: maxTokens,
      messages: [
        { role: 'system', content: systemPrompt },
        ...messages,
      ],
    };

    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => res.statusText);
      throw new Error(`LLM API error ${res.status}: ${text}`);
    }

    const data = (await res.json()) as OpenAIResponse;
    const content = data.choices[0]?.message?.content;
    if (!content) throw new Error('Empty response from LLM API');
    return content;
  }
}

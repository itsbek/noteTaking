export interface LLMMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** Minimal interface all LLM providers must implement. */
export interface LLMProvider {
  chat(messages: LLMMessage[], systemPrompt: string, maxTokens?: number): Promise<string>;
}

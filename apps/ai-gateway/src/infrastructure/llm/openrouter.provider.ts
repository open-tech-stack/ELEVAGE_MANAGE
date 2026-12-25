import { Inject, Injectable, Logger } from '@nestjs/common';
import { AI_CONFIG, AiConfig } from '../../config/ai.config';
import { AiNotConfiguredError, AiUnavailableError } from '../../domain/errors';
import { ChatMessage, Completion, LlmProvider } from '../../domain/ports/ports';

interface OpenRouterReply { model?: string; choices?: Array<{ message?: { content?: string | null } }>; error?: { message?: string; code?: number | string } }

/** OpenRouter (modèles gratuits). Plusieurs modèles configurés : OpenRouter essaie le suivant si le premier est indisponible. */
@Injectable()
export class OpenRouterProvider extends LlmProvider {
  private readonly logger = new Logger('OpenRouter');
  constructor(@Inject(AI_CONFIG) private readonly config: AiConfig) { super(); }

  async complete(messages: ChatMessage[]): Promise<Completion> {
    if (!this.config.OPENROUTER_API_KEY) throw new AiNotConfiguredError();
    const [first, ...rest] = this.config.AI_MODELS;
    let res: Response;
    try {
      res = await fetch(`${this.config.OPENROUTER_BASE_URL}/chat/completions`, {
        method: 'POST', signal: AbortSignal.timeout(this.config.AI_TIMEOUT_MS),
        headers: { 'content-type': 'application/json', authorization: `Bearer ${this.config.OPENROUTER_API_KEY}`, 'HTTP-Referer': this.config.AI_APP_URL, 'X-Title': this.config.AI_APP_NAME },
        body: JSON.stringify({ model: first, ...(rest.length && { models: [first, ...rest] }), messages, max_tokens: this.config.AI_MAX_TOKENS, temperature: this.config.AI_TEMPERATURE }),
      });
    } catch (e) { throw new AiUnavailableError((e as Error).name); }

    const body = (await res.json().catch(() => ({}))) as OpenRouterReply;
    const text = body.choices?.[0]?.message?.content;
    if (!res.ok || body.error || !text) {
      this.logger.warn(`Réponse inutilisable (HTTP ${res.status}) : ${body.error?.message ?? 'vide'}`);
      throw new AiUnavailableError(`HTTP ${res.status}`);
    }
    // Certains modèles de raisonnement renvoient leur réflexion entre balises : on ne la montre pas.
    const clean = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    if (!clean) throw new AiUnavailableError('réponse vide');
    return { text: clean, model: body.model ?? first };
  }
}

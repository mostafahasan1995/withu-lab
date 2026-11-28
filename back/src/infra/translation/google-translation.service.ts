import { TranslationService } from './translation.types';

const ENDPOINT = 'https://translate.googleapis.com/translate_a/single';

type FetchLike = (
  url: string,
  init: { method: string; body: URLSearchParams },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/**
 * Google Translate through the free web endpoint, like the old `stichoza/google-translate-php`.
 * It is unofficial (no key, no SLA, may be rate limited), which is why it sits behind
 * `TranslationService`: the official Cloud Translation API can replace it without other changes.
 */
export class GoogleTranslationService implements TranslationService {
  constructor(private readonly fetcher: FetchLike = fetch) {}

  async translate(text: string, target: string): Promise<string> {
    if (!text.trim()) {
      return text;
    }
    const body = new URLSearchParams({
      client: 'gtx',
      sl: 'auto',
      tl: target,
      dt: 't',
      q: text,
    });
    const response = await this.fetcher(ENDPOINT, { method: 'POST', body });
    if (!response.ok) {
      throw new Error(`Translation failed with HTTP ${response.status}`);
    }
    return joinSentences(await response.json());
  }
}

/** The answer is `[[[translated, original, ...], ...], ...]`: one entry per sentence. */
function joinSentences(payload: unknown): string {
  const sentences = Array.isArray(payload) ? (payload[0] as unknown) : null;
  if (!Array.isArray(sentences)) {
    throw new Error('Unexpected translation response');
  }
  return sentences
    .map((sentence) =>
      Array.isArray(sentence) && typeof sentence[0] === 'string'
        ? sentence[0]
        : '',
    )
    .join('');
}

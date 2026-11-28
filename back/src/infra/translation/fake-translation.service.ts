import { TranslationService } from './translation.types';

/** Fake for tests: no network, output is `[<target>] <text>`. */
export class FakeTranslationService implements TranslationService {
  readonly calls: { text: string; target: string }[] = [];

  translate(text: string, target: string): Promise<string> {
    this.calls.push({ text, target });
    return Promise.resolve(`[${target}] ${text}`);
  }
}

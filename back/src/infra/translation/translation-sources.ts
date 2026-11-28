import { Injectable } from '@nestjs/common';
import { TranslationSource } from './translation.types';

/** Modules register the tables that are translated; the job finds them by key. */
@Injectable()
export class TranslationSources {
  private readonly sources = new Map<string, TranslationSource>();

  register(source: TranslationSource): void {
    this.sources.set(source.key, source);
  }

  get(key: string): TranslationSource {
    const source = this.sources.get(key);
    if (!source) {
      throw new Error(`No translation source registered for "${key}"`);
    }
    return source;
  }
}

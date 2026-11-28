/** Provider name of the translation service. */
export const TRANSLATION_SERVICE = 'TRANSLATION_SERVICE';

export interface TranslationService {
  /** Translates `text` into the language `target` (e.g. `en`, `fr`). The source language is detected. */
  translate(text: string, target: string): Promise<string>;
}

/** A table whose texts are translated into the active languages. */
export interface TranslationSource {
  /** Name used in the stored key, e.g. `Cities` (stored as `Cities.<lang>`). */
  key: string;
  /** Columns that are translated. */
  attributes: string[];
  /** All rows, for the "constants" mode (small lookup tables). */
  loadAll(): Promise<Record<string, unknown>[]>;
  /** One row, for the "content" mode (translations kept in a JSON file per row). */
  loadOne?(id: string): Promise<TranslatableRow | null>;
  /** Saves the `translate_file_path` of a row, for the "content" mode. */
  saveFilePath?(id: string, path: string): Promise<void>;
  /**
   * Texts of a row that are already known in `lang` (e.g. the English name of a city).
   * They are used as they are, instead of the machine translation of those attributes.
   * `row` is a `loadAll` row (constants) or the `values` of a `loadOne` row (content).
   */
  knownTexts?(
    row: Record<string, unknown>,
    lang: string,
  ): Record<string, string> | Promise<Record<string, string>>;
}

export interface TranslatableRow {
  id: string;
  translateFilePath: string | null;
  values: Record<string, unknown>;
}

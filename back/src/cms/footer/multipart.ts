import type { UploadedFile } from '../../infra/storage/storage.types';

/** An uploaded file as multer reports it, with the form field it came in. */
export type FieldFile = UploadedFile & { fieldname: string };

type Node = Record<string, unknown> | unknown[];

/** `groups[0][items][1][icon]` -> `['groups', '0', 'items', '1', 'icon']`. */
export function fieldPath(fieldname: string): string[] {
  return fieldname.split(/[[\]]+/).filter(Boolean);
}

/**
 * Puts each uploaded file into the parsed body at the place its field name
 * says, so nested forms look the same with and without files.
 */
export function attachFiles(
  body: Record<string, unknown>,
  files: FieldFile[],
): Record<string, unknown> {
  const root = structuredClone(body);
  for (const file of files) {
    const path = fieldPath(file.fieldname);
    let node: Node = root;
    for (const [index, key] of path.slice(0, -1).entries()) {
      const next = path[index + 1];
      const container = node as Record<string, unknown>;
      if (typeof container[key] !== 'object' || container[key] === null) {
        container[key] = /^\d+$/.test(next) ? [] : {};
      }
      node = container[key] as Node;
    }
    (node as Record<string, unknown>)[path[path.length - 1]] = file;
  }
  return root;
}

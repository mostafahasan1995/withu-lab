import { asText } from '../support/text';
import { isURL } from 'class-validator';
import {
  type ValidationIssue,
  ValidationFailedException,
} from '../../common/validation/validation-failed.exception';
import type { UploadedFile } from '../../infra/storage/storage.types';

export type Operation = 'create' | 'update' | 'delete';
const OPERATIONS: Operation[] = ['create', 'update', 'delete'];
const IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/bmp',
  'image/gif',
  'image/svg+xml',
  'image/webp',
];

export interface SocialMediaInput {
  operation: Operation;
  id?: string;
  icon?: UploadedFile;
  url?: string;
  /** Name shown next to the icon; absent stays untouched, `null` clears it. */
  name?: string | null;
}

export interface ItemInput {
  operation: Operation;
  id?: string;
  icon?: UploadedFile;
  content?: string;
  url?: string;
  page_id?: string;
  sort?: number;
}

export interface GroupInput {
  operation: Operation;
  id?: string;
  name?: string;
  items?: ItemInput[];
}

/**
 * Old FooterRequest. A text field that is absent stays untouched, `null` clears it.
 * Without `id` the call edits the newest footer (the one the site shows), or creates the first.
 */
export interface FooterInput {
  id?: string;
  logo?: UploadedFile;
  /** True removes the current logo (a new `logo` file wins over it). */
  remove_logo?: boolean;
  introduction?: string | null;
  copyright?: string | null;
  social_media?: SocialMediaInput[];
  groups?: GroupInput[];
}

type Raw = Record<string, unknown>;

const isFile = (value: unknown): value is UploadedFile =>
  typeof value === 'object' && value !== null && 'buffer' in value;
// Laravel turns empty strings into null before validating.
const clean = (value: unknown) => (value === '' ? null : value);
// Laravel `boolean`: true, false, 1, 0, "1", "0" (plus "true" / "false" from forms).
const BOOLEANS = new Map<unknown, boolean>([
  [true, true],
  [false, false],
  [1, true],
  [0, false],
  ['1', true],
  ['0', false],
  ['true', true],
  ['false', false],
]);
const isObject = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const asList = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : isObject(value) ? Object.values(value) : [];

class Issues {
  readonly list: ValidationIssue[] = [];

  add(path: string, rule: string, args: Record<string, unknown> = {}) {
    this.list.push({ path, rule, args, fallback: `The ${path} is invalid.` });
  }

  required(path: string, value: unknown): boolean {
    const missing = clean(value) === null || clean(value) === undefined;
    if (missing) {
      this.add(path, 'required');
    }
    return !missing;
  }

  text(path: string, value: unknown, nullable = false) {
    const v = clean(value);
    if (v === undefined || (v === null && nullable)) return;
    if (typeof v !== 'string') this.add(path, 'string');
  }

  boolean(path: string, value: unknown): boolean | undefined {
    const v = clean(value);
    if (v === undefined || v === null) return undefined;
    if (!BOOLEANS.has(v)) this.add(path, 'boolean');
    return BOOLEANS.get(v);
  }

  url(path: string, value: unknown) {
    const v = clean(value);
    if (v === undefined) return;
    if (
      typeof v !== 'string' ||
      !isURL(v, { require_protocol: true, require_tld: false })
    ) {
      this.add(path, 'url');
    }
  }

  image(path: string, value: unknown) {
    if (
      value !== undefined &&
      value !== null &&
      !(isFile(value) && IMAGE_TYPES.includes(value.mimetype))
    ) {
      this.add(path, 'image');
    }
  }

  operation(path: string, value: unknown): Operation | null {
    if (!this.required(path, value)) return null;
    if (!OPERATIONS.includes(value as Operation)) {
      this.add(path, 'in');
      return null;
    }
    return value as Operation;
  }
}

/**
 * Validates the footer form the way FooterRequest does and returns it typed.
 * Checks that need the database (`exists`) are done by the service.
 */
export function parseFooterRequest(raw: Raw): FooterInput {
  const issues = new Issues();
  const input: FooterInput = {};

  if (clean(raw.id) !== undefined && clean(raw.id) !== null) {
    input.id = asText(raw.id);
  }
  issues.image('logo', raw.logo);
  if (isFile(raw.logo)) input.logo = raw.logo;
  const removeLogo = issues.boolean('remove_logo', raw.remove_logo);
  if (removeLogo !== undefined) input.remove_logo = removeLogo;
  for (const name of ['introduction', 'copyright'] as const) {
    issues.text(name, raw[name], true);
    if (raw[name] !== undefined)
      input[name] = clean(raw[name]) as string | null;
  }

  if (raw.social_media !== undefined) {
    input.social_media = asList(raw.social_media).map((entry, i) =>
      parseSocial(issues, entry, `social_media.${i}`),
    );
  }
  if (raw.groups !== undefined) {
    input.groups = asList(raw.groups).map((entry, i) =>
      parseGroup(issues, entry, `groups.${i}`),
    );
  }

  if (issues.list.length) {
    throw new ValidationFailedException(issues.list);
  }
  return input;
}

function parseSocial(
  issues: Issues,
  entry: unknown,
  path: string,
): SocialMediaInput {
  const row = isObject(entry) ? entry : {};
  if (!isObject(entry)) issues.add(path, 'array');
  const operation = issues.operation(`${path}.operation`, row.operation);
  const needsId = operation === 'update' || operation === 'delete';
  if (needsId) issues.required(`${path}.id`, row.id);
  if (operation === 'create') {
    issues.required(`${path}.icon`, row.icon);
    issues.required(`${path}.url`, row.url);
  }
  issues.image(`${path}.icon`, row.icon);
  issues.url(`${path}.url`, row.url);
  issues.text(`${path}.name`, row.name, true);
  return {
    operation: operation ?? 'create',
    id: row.id ? asText(row.id) : undefined,
    icon: isFile(row.icon) ? row.icon : undefined,
    url: typeof row.url === 'string' ? row.url : undefined,
    ...(row.name !== undefined
      ? { name: typeof row.name === 'string' && row.name ? row.name : null }
      : {}),
  };
}

function parseGroup(issues: Issues, entry: unknown, path: string): GroupInput {
  const row = isObject(entry) ? entry : {};
  if (!isObject(entry)) issues.add(path, 'array');
  const operation = issues.operation(`${path}.operation`, row.operation);
  if (operation === 'update' || operation === 'delete') {
    issues.required(`${path}.id`, row.id);
  }
  if (operation === 'create') issues.required(`${path}.name`, row.name);
  issues.text(`${path}.name`, row.name);
  const items =
    row.items === undefined
      ? undefined
      : asList(row.items).map((item, i) =>
          parseItem(issues, item, `${path}.items.${i}`),
        );
  return {
    operation: operation ?? 'create',
    id: row.id ? asText(row.id) : undefined,
    name: typeof row.name === 'string' ? row.name : undefined,
    items,
  };
}

function parseItem(issues: Issues, entry: unknown, path: string): ItemInput {
  const row = isObject(entry) ? entry : {};
  const operation = issues.operation(`${path}.operation`, row.operation);
  if (operation === 'update' || operation === 'delete') {
    issues.required(`${path}.id`, row.id);
  }
  issues.image(`${path}.icon`, row.icon);
  issues.text(`${path}.content`, row.content);
  issues.url(`${path}.url`, row.url);
  issues.text(`${path}.page_id`, row.page_id);
  const sort = clean(row.sort);
  if (operation === 'create') issues.required(`${path}.sort`, row.sort);
  if (sort !== undefined && sort !== null) {
    const number = Number(sort);
    if (!Number.isInteger(number)) issues.add(`${path}.sort`, 'integer');
    else if (number < 0) issues.add(`${path}.sort`, 'min_numeric', { min: 0 });
  }
  return {
    operation: operation ?? 'create',
    id: row.id ? asText(row.id) : undefined,
    icon: isFile(row.icon) ? row.icon : undefined,
    content: typeof row.content === 'string' ? row.content : undefined,
    url: typeof row.url === 'string' ? row.url : undefined,
    page_id: typeof row.page_id === 'string' ? row.page_id : undefined,
    sort: sort === undefined || sort === null ? undefined : Number(sort),
  };
}

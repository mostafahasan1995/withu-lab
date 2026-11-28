import { asText } from '../cms/support/text';
import type { UploadedFile } from '../infra/storage/storage.types';

type Raw = Record<string, unknown>;

export type FieldFile = UploadedFile & { fieldname: string };

/** An experience as the business form sends it (no validation in the old route). */
export interface ExperienceInput {
  columns: Raw;
  languageIds: string[];
  exceptionIds: string[];
  features: { id: string; title: string | null }[];
  categoryChildren: { id: string; count: number }[];
  location: Raw | null;
  mainImage?: UploadedFile;
  images: UploadedFile[];
}

const COLUMNS = [
  'title',
  'link',
  'description',
  'special',
  'period',
  'max_num_person',
  'closed',
  'discount',
  'price_discount',
  'experiences_category_id',
  'package_price',
  'reservation_type',
  'cancel_description',
  'infant_price',
  'child_price',
  'main_price',
  'status',
] as const;

const isObject = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Form arrays arrive as `[...]` in JSON and as `{ "0": ... }` in multipart. */
const asList = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : isObject(value) ? Object.values(value) : [];

const BOOLEAN_COLUMNS = ['special', 'closed', 'discount', 'status'];

function toBoolean(value: unknown): unknown {
  if (value === 'true' || value === '1' || value === 1) return true;
  if (value === 'false' || value === '0' || value === 0) return false;
  return value;
}

/** Reads the experience form: its columns, relations and uploaded files. */
export function readExperienceInput(
  body: Raw,
  files: FieldFile[],
): ExperienceInput {
  const columns: Raw = {};
  for (const name of COLUMNS) {
    if (body[name] !== undefined) {
      columns[name] = BOOLEAN_COLUMNS.includes(name)
        ? toBoolean(body[name])
        : body[name];
    }
  }
  return {
    columns,
    languageIds: asList(body.language).map(String),
    exceptionIds: asList(body.exceptions).map(String),
    features: asList(body.features)
      .filter(isObject)
      .map((feature) => ({
        id: asText(feature.id),
        title: feature.title == null ? null : asText(feature.title),
      })),
    categoryChildren: asList(body.category_child)
      .filter(isObject)
      .map((child) => ({
        id: asText(child.id),
        count: Number(child.count ?? 0),
      })),
    location: isObject(body.location) ? body.location : null,
    mainImage: files.find((file) => file.fieldname === 'main_image'),
    images: files.filter((file) => /^images(\[\d*\])?$/.test(file.fieldname)),
  };
}

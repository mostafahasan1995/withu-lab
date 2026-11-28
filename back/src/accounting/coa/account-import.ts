import { randomUUID } from 'node:crypto';
import { isUuid } from '../../common/validation/is-uuid';
import { codeLevel, nextFreeNumber } from './account-codes';

/** One data row of the import sheet (columns A to F, from row 4). */
export interface ImportRow {
  parent: string;
  nameAr: string | null;
  nameEn: string | null;
  descriptionAr: string | null;
  descriptionEn: string | null;
}

export interface KnownAccount {
  id: string;
  code: string;
  nature: 'debit' | 'credit';
  /** Type a child of this account gets (the sub type when the account has several). */
  childTypeId: string | null;
}

export interface ImportContext {
  /** Codes of the top-level accounts the business sees. */
  rootCodes: readonly string[];
  byCode(code: string): KnownAccount | undefined;
  byId(id: string): KnownAccount | undefined;
  childCodes(accountId: string): string[];
  assetsTypeId: string | null;
  /** The parent names the template offered (column G). */
  parentNames: readonly string[];
  newId?: () => string;
}

export interface ImportedAccount {
  id: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  code: string;
  /** Existing account id or the id of an earlier row; null for a top-level account. */
  parentId: string | null;
  typeId: string;
  position: number;
  nature: 'debit' | 'credit';
}

const MAIN_ACCOUNT = ['حساب_رئيسي_0', 'Main_Account_0'];
const SUB_ACCOUNT = /^(.*)_(\d+)$/;
const pad2 = (n: number) => String(n).padStart(2, '0');

interface Draft {
  id: string;
  row: ImportRow;
  /** uuid of a known account, or the name of another row until resolved. */
  parent: string | null;
  code: string | null;
  typeId: string | null;
}

/** Port of the old `AccountTreeImportService::prepareTreeAccountsData`. */
export function prepareImport(
  rows: readonly ImportRow[],
  context: ImportContext,
): ImportedAccount[] {
  const newId = context.newId ?? randomUUID;
  let drafts = rows.flatMap((row): Draft[] => {
    const resolved = resolveParent(row.parent, context);
    return resolved ? [{ id: newId(), row, ...resolved, typeId: null }] : [];
  });
  drafts = linkParents(drafts);
  drafts.forEach((draft) => (draft.typeId = typeOf(draft, drafts, context)));
  fixDuplicateCodes(drafts);
  completeCodes(drafts);

  return drafts.flatMap((draft): ImportedAccount[] =>
    draft.code && draft.typeId
      ? [
          {
            id: draft.id,
            nameAr: draft.row.nameAr!,
            nameEn: draft.row.nameEn!,
            descriptionAr: draft.row.descriptionAr,
            descriptionEn: draft.row.descriptionEn,
            code: draft.code,
            parentId: draft.parent,
            typeId: draft.typeId,
            position: codeLevel(draft.code),
            nature: natureOf(draft, drafts, context),
          },
        ]
      : [],
  );
}

function resolveParent(
  parentName: string,
  context: ImportContext,
): { parent: string | null; code: string | null } | null {
  if (MAIN_ACCOUNT.includes(parentName)) {
    const used = context.rootCodes.map((code) => parseInt(code, 10));
    const code = used.length ? nextFreeNumber(used) : '01';
    return { parent: null, code };
  }
  const match = SUB_ACCOUNT.exec(parentName);
  if (!match) return { parent: parentName, code: null };

  const code = (match[2].match(/.{1,2}/g) ?? []).join('.');
  const account = context.byCode(code);
  if (!account) return null;
  const children = context
    .childCodes(account.id)
    .map((child) => parseInt(child.split('.').pop() ?? '0', 10));
  const next = children.length ? nextFreeNumber(children) : '01';
  const known = context.parentNames.includes(parentName);
  return {
    parent: known ? account.id : parentName,
    code: next ? `${account.code}.${next}` : null,
  };
}

/** Replaces parent names by the ids of earlier rows; drops rows without names or parent. */
function linkParents(drafts: Draft[]): Draft[] {
  const ids = new Map<string, string>();
  const kept: Draft[] = [];
  for (const draft of drafts) {
    const { nameAr, nameEn } = draft.row;
    const parent = draft.parent;
    const unknownParent =
      parent !== null && !isUuid(parent) && !ids.has(parent);
    if (!nameAr || !nameEn || unknownParent) continue;
    if (parent !== null && !isUuid(parent)) draft.parent = ids.get(parent)!;
    ids.set(nameAr, draft.id);
    ids.set(nameEn, draft.id);
    kept.push(draft);
  }
  return kept;
}

function typeOf(
  draft: Draft,
  drafts: readonly Draft[],
  context: ImportContext,
): string | null {
  if (draft.parent === null) return context.assetsTypeId;
  const known = context.byId(draft.parent);
  if (known) return known.childTypeId;
  return drafts.find((other) => other.id === draft.parent)?.typeId ?? null;
}

function natureOf(
  draft: Draft,
  drafts: readonly Draft[],
  context: ImportContext,
): 'debit' | 'credit' {
  if (draft.parent === null) return 'debit';
  const known = context.byId(draft.parent);
  if (known) return known.nature;
  const parent = drafts.find((other) => other.id === draft.parent);
  return parent ? natureOf(parent, drafts, context) : 'debit';
}

/** Rows that got the same code are shifted one number each, the first keeps its code. */
function fixDuplicateCodes(drafts: Draft[]): void {
  const groups = new Map<string, Draft[]>();
  for (const draft of drafts) {
    if (draft.code)
      groups.set(draft.code, [...(groups.get(draft.code) ?? []), draft]);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.forEach((draft, increment) => {
      const parts = draft.code!.split('.');
      const last = pad2(parseInt(parts.pop()!, 10) + increment);
      draft.code = [...parts, last].join('.');
    });
  }
}

/** Gives rows whose parent is another row of the sheet `parentCode.01`, `.02`, ... */
function completeCodes(drafts: Draft[]): void {
  for (const parent of drafts) {
    let counter = 1;
    for (const child of drafts) {
      if (child.code === null && child.parent === parent.id) {
        child.code = `${parent.code ?? ''}.${pad2(counter++)}`;
      }
    }
  }
}

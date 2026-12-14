// Shared state of one run: the API client, the logins, the manifest and the summary.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dataOf, loginAdmin, rowsOf } from './client.mjs';

const RIYADH_OFFSET_MS = 3 * 60 * 60 * 1000;

/** `YYYY-MM-DD` of today (Riyadh) plus `offset` days. */
export function day(offset = 0, now = new Date()) {
  const local = new Date(now.getTime() + RIYADH_OFFSET_MS);
  local.setUTCDate(local.getUTCDate() + offset);
  return local.toISOString().slice(0, 10);
}

export const norm = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase();

export function createContext({ api, env, log }) {
  const manifest = loadManifest(env.manifestPath);
  const summary = new Map();
  let admin = null;

  const screen = (name) => {
    if (!summary.has(name))
      summary.set(name, { created: 0, existing: 0, failed: 0, notes: [] });
    return summary.get(name);
  };

  const ctx = {
    api,
    env,
    log,
    manifest,
    /** Ids found or made during the run, by kind and key (units by U1.., customers by C1..). */
    refs: {},
    business: null,
    testUser: null,

    async admin() {
      if (!admin) {
        if (!env.adminEmail || !env.adminPassword)
          throw new Error(
            'WITHU_ADMIN_EMAIL / WITHU_ADMIN_PASSWORD are not set',
          );
        admin = await loginAdmin(api, env.adminEmail, env.adminPassword);
      }
      return admin;
    },

    /** GET as the business. */
    get: (path, query) => api.get(path, query, ctx.business.token),
    post: (path, body) => api.post(path, body, ctx.business.token),
    put: (path, body) => api.put(path, body, ctx.business.token),

    /** Every row of a business list (Laravel page or plain array), up to `max` rows. */
    async list(path, query = {}, max = 300) {
      const rows = [];
      for (let page = 1; page <= 20; page += 1) {
        const answer = await ctx.get(path, { per_page: 100, ...query, page });
        const data = dataOf(answer);
        rows.push(...rowsOf(answer));
        const last =
          data && typeof data === 'object' && !Array.isArray(data)
            ? Number(data.last_page ?? 1)
            : 1;
        if (page >= last || rows.length >= max) break;
      }
      return rows;
    },

    /** Notes one created row in the manifest and the summary. */
    created(group, key, entry) {
      screen(group).created += 1;
      manifest.records[group] ??= {};
      manifest.records[group][key] = {
        ...entry,
        created_at: new Date().toISOString(),
      };
      log(`  + ${group} ${key}`);
    },

    /** A row that was already there (made by an earlier run or by hand). */
    existing(group, key, id) {
      screen(group).existing += 1;
      const known = manifest.records[group]?.[key];
      if (known && id && !known.id) known.id = id;
    },

    failed(group, key, error) {
      screen(group).failed += 1;
      screen(group).notes.push(`${key}: ${error.message ?? error}`);
      log(`  ! ${group} ${key}: ${error.message ?? error}`);
    },

    /** A whole screen or part that the script does not seed, with the reason. */
    skipped(group, reason) {
      screen(group).notes.push(`skipped: ${reason}`);
      manifest.skipped[group] = reason;
      log(`  - ${group} skipped: ${reason}`);
    },

    note(group, text) {
      screen(group).notes.push(text);
    },

    save() {
      manifest.updated_at = new Date().toISOString();
      writeFileSync(env.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    },

    summary,
  };
  return ctx;
}

function loadManifest(path) {
  if (existsSync(path)) {
    const loaded = JSON.parse(readFileSync(path, 'utf8'));
    loaded.records ??= {};
    loaded.skipped ??= {};
    return loaded;
  }
  return { records: {}, skipped: {} };
}

/**
 * Runs `create` for every item whose key is not already in `existing` (a Map key -> id).
 * Errors are counted per item, so one bad row does not stop the others.
 */
export async function ensureEach(
  ctx,
  group,
  items,
  { keyOf, existing, create },
) {
  for (const item of items) {
    const key = keyOf(item);
    const found = existing.get(norm(key));
    if (found) {
      ctx.existing(group, key, found);
      continue;
    }
    try {
      const entry = await create(item);
      if (entry) {
        ctx.created(group, key, entry);
        existing.set(norm(key), entry.id ?? true);
      }
    } catch (error) {
      ctx.failed(group, key, error);
    }
  }
}

/** Map of `norm(keyField)` -> id for list rows. */
export const indexBy = (rows, keyOf) =>
  new Map(rows.map((row) => [norm(keyOf(row)), row.id]));

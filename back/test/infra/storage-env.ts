import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Import this first in a spec: the app reads the environment when AppModule is
 * imported, so the local storage folder must be set before that.
 */
export const storageDir = mkdtempSync(join(tmpdir(), 'withu-e2e-'));
process.env.STORAGE_LOCAL_DIR = storageDir;

// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { isolatedTestEnvironment } from './test-environment.mjs';

const initial = isolatedTestEnvironment();
const id = createHash('sha256').update(process.argv.join('|')).digest('hex').slice(0, 16);
const directory = path.join(initial.root, 'cases', id);
fs.mkdirSync(directory, { recursive: true });
const file = path.join(directory, 'test.sqlite');
fs.copyFileSync(process.env.FRENCHPREP_TEST_TEMPLATE_DATABASE, file);
process.env.FRENCHPREP_TEST_DATABASE_URL = `file:${file.replaceAll('\\', '/')}`;
process.env.TEMP = directory;
process.env.TMP = directory;
process.env.TMPDIR = directory;
// Tests which deliberately mock fetch still work; accidental live HTTP cannot.
const nativeFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  const allowed = process.env.FRENCHPREP_TEST_BASE_URL;
  if (!allowed || url.origin !== new URL(allowed).origin)
    throw new Error(`Unmocked network request blocked in isolated tests: ${url.origin}`);
  return nativeFetch(input, init);
};

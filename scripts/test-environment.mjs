// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from 'node:fs';
import path from 'node:path';

/** Validate before constructing any test Prisma client or starting a browser. */
/** @param {Record<string, string | undefined>} env */
export function isolatedTestEnvironment(env = process.env) {
  const rootValue = env.FRENCHPREP_TEST_ROOT;
  const url = env.FRENCHPREP_TEST_DATABASE_URL;
  if (!rootValue || !url?.startsWith('file:'))
    throw new Error('Tests require an isolated database. Run npm test or npm run test:e2e.');
  const root = fs.realpathSync(rootValue);
  const marker = JSON.parse(fs.readFileSync(path.join(root, '.frenchprep-test.json'), 'utf8'));
  if (marker.format !== 'frenchprep-isolated-tests-v1') throw new Error('Invalid test environment marker.');
  const database = url.slice(5);
  if (!path.isAbsolute(database) || /[?#]/.test(database)) throw new Error('Test database must be an absolute local file.');
  const resolved = fs.existsSync(database) ? fs.realpathSync(database) : path.join(fs.realpathSync(path.dirname(database)), path.basename(database));
  const relative = path.relative(root, resolved);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Test database escapes the isolated test directory.');
  for (const live of marker.protectedDatabases || []) {
    if (!fs.existsSync(live) || !fs.existsSync(resolved)) continue;
    const a = fs.statSync(live), b = fs.statSync(resolved);
    if (a.dev === b.dev && a.ino === b.ino) throw new Error('Test database points to learner data.');
  }
  return { root, database: resolved, url: `file:${resolved.replaceAll('\\', '/')}` };
}

/** @param {Record<string, string | undefined>} env */
export function isolatedBrowserURL(env = process.env) {
  isolatedTestEnvironment(env);
  const url = new URL(env.FRENCHPREP_TEST_BASE_URL || 'http://invalid');
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname) || !url.port || url.port === '3000')
    throw new Error('Browser tests require their own local server and port, never the everyday app.');
  return url.origin;
}

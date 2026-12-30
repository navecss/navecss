/**
 * The cache webpack saves to disk for a dev server: a config whose server saves it at once, and
 * whether it holds the app's stylesheet. Not a test file and registers no tests.
 */
import { lutimesSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'

import type { NextApp } from './next-app.ts'

/**
 * A `next.config.mjs` with webpack's cache written 0.3 seconds after a compile. By default a dev
 * server writes it only after a minute with nothing to do.
 */
export function configSavingAtOnce(transpilePackages: readonly string[] = []): string {
  return [
    "import { withNave } from '@navecss/prune'",
    '',
    'export default withNave({',
    `  transpilePackages: ${JSON.stringify(transpilePackages)},`,
    '  webpack: (config) => {',
    '    config.cache.idleTimeout = 300',
    '    config.cache.idleTimeoutForInitialStore = 300',
    '    config.cache.idleTimeoutAfterLargeChanges = 300',
    '    return config',
    '  },',
    '})',
    '',
  ].join('\n')
}

/**
 * Dates every file the app was made of an hour back. Webpack does not trust a file written within
 * the last seconds, and builds what read it again whatever else it knows.
 */
export function ageFiles(app: NextApp): void {
  const then = new Date(Date.now() - 3_600_000)
  const age = (directory: string): void => {
    const entries = readdirSync(directory, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.next') continue
      const at = path.join(directory, entry.name)
      if (entry.isDirectory()) age(at)
      lutimesSync(at, then, then)
    }
  }
  age(app.top)
}

/**
 * Whether the cache webpack saved for the browser's compile holds the app's stylesheet.
 */
export function isStylesheetSaved(app: NextApp, atom: string): boolean {
  const saved = path.join(app.dir, '.next/dev/cache/webpack/client-development')
  return readdirSync(saved)
    .filter((name) => /^\d+\.pack\.gz$/u.test(name))
    .some((name) => gunzipSync(readFileSync(path.join(saved, name))).includes(atom))
}

/**
 * Tailwind CSS 4 beside a Next.js app, for the rows that list its PostCSS plugin with Nave's. Not a
 * test file and registers no tests.
 */
import { mkdirSync, realpathSync, symlinkSync } from 'node:fs'
import path from 'node:path'

import type { NextApp } from './next-app.ts'

import { PACKAGE_ROOT } from './next-process.ts'

/**
 * Links the Tailwind this package installs, and its PostCSS plugin, into the app's `node_modules`.
 */
export function linkTailwind(app: NextApp): void {
  for (const name of ['@tailwindcss/postcss', 'tailwindcss']) {
    const at = path.join(app.dir, 'node_modules', name)
    mkdirSync(path.dirname(at), { recursive: true })
    symlinkSync(realpathSync(path.join(PACKAGE_ROOT, 'node_modules', name)), at, 'dir')
  }
}

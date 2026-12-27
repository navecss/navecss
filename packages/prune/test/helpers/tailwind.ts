/**
 * Tailwind CSS 4 beside a Next.js app, for the rows that follow the README's advice on listing its
 * PostCSS plugin with Nave's. npm installs it into a scratch directory of this package the first
 * time a test asks for it, as it does the oldest Next.js: no package here depends on it. Not a test
 * file and registers no tests.
 */
import { mkdirSync, symlinkSync } from 'node:fs'
import path from 'node:path'

import type { NextApp } from './next-app.ts'

import { PACKAGE_ROOT } from './next-process.ts'
import { installedIn } from './scratch-install.ts'

export const TAILWIND_VERSION = '4.3.5'

const NAMES = ['@tailwindcss/postcss', 'tailwindcss'] as const

/**
 * Links Tailwind and its PostCSS plugin into the app's `node_modules`, installing them first when
 * this package has no copy.
 */
export async function linkTailwind(app: NextApp): Promise<void> {
  const directory = path.join(PACKAGE_ROOT, `.nave-next-tailwind-${TAILWIND_VERSION}`)
  await installedIn(directory, {
    dependencies: Object.fromEntries(NAMES.map((name) => [name, TAILWIND_VERSION])),
    wanted: NAMES[0],
  })
  for (const name of NAMES) {
    const at = path.join(app.dir, 'node_modules', name)
    mkdirSync(path.dirname(at), { recursive: true })
    symlinkSync(path.join(directory, 'node_modules', name), at, 'dir')
  }
}

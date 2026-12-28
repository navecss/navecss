/**
 * The test-only PostCSS plugin that takes out the order statement a Nave plugin wrote, and the
 * PostCSS configs that list it. The layer order check's real builds list it after Nave's plugin:
 * they test the check on stylesheets that depend on their load order, and with the statement in
 * each of them none does. Not a test file and registers no tests.
 */
import type { PluginCreator } from 'postcss'

import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { PACKAGE_ROOT } from './next-process.ts'

const PLUGIN = path.join(PACKAGE_ROOT, 'test/fixtures/order-remover.cjs')

const load = createRequire(import.meta.url)

/**
 * The plugin itself.
 */
export const orderRemover = load('../fixtures/order-remover.cjs') as PluginCreator<never>

/**
 * A PostCSS config that lists `plugins`, in this order.
 */
export const configOf = (plugins: readonly string[]): string =>
  `export default { plugins: { ${plugins.map((name) => `'${name}': {}`).join(', ')} } }\n`

/**
 * A PostCSS config that lists the Nave plugin of `packageName`, then the remover.
 */
export const removedConfig = (packageName: '@navecss/core' | '@navecss/prune'): string =>
  configOf([`${packageName}/postcss`, 'order-remover'])

/**
 * Puts the remover into an app's `node_modules`, where a PostCSS config finds it by name.
 */
export function installOrderRemover(app: { readonly dir: string }): void {
  const at = path.join(app.dir, 'node_modules/order-remover')
  mkdirSync(at, { recursive: true })
  copyFileSync(PLUGIN, path.join(at, 'index.cjs'))
  writeFileSync(
    path.join(at, 'package.json'),
    JSON.stringify({ main: './index.cjs', name: 'order-remover', version: '0.0.0' }),
  )
}

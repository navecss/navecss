/**
 * The pieces the rows of AC-used-atoms-52 for a `createRequire()` take share: the listed package
 * `@acme/ui` and the application module that takes a file of a package through `createRequire()`,
 * the line the build prints for that take, and the checks every such line must pass.
 */
import { expect } from 'vitest'

import { IMPORT } from './used-atoms-rows.ts'

export const CREATE_REQUIRE = "import { createRequire } from 'node:module'\n"
export const MENU_IMPORT = "import { Menu } from '@acme/ui'\n"
export const CN = "export { cx as cn } from '@navecss/core/cx'\n"
export const JOIN = "export const cn = (...a) => a.join(' ')\n"
const MENU_JS = `${IMPORT}export const Menu = () => cx('flex')\n`
export const ACME = {
  'index.js': "export { Menu } from './menu.js'\n",
  'menu.js': MENU_JS,
  'cn.js': CN,
}
export const READS = 'the build does not read what createRequire() reaches'
export const REMEDY = 'Import that specifier instead'
export const ESCAPE = "ship every atom with atomic: 'all' in navePlugin()"

/**
 * `src/App.ts` beside `import { Menu } from '@acme/ui'`, taking `cn` from `specifier` through
 * `createRequire()` and calling it with `'block'`.
 */
export function takingApp(specifier: string, menu = MENU_IMPORT): string {
  return `${menu}${CREATE_REQUIRE}const { cn } = createRequire(import.meta.url)('${specifier}')\nexport const A = [Menu, cn('block')]\n`
}

/**
 * The line of the error that names the module `label` and its take of `specifier`.
 */
export function takeLine(
  error: string | undefined,
  label: string,
  specifier: string,
): string | undefined {
  return error
    ?.split('\n')
    .find((line) => line.startsWith(`${label}: requires '${specifier}' through createRequire()`))
}

/**
 * The line of `error` for the take of `specifier` in `label`, after asserting that it says what the
 * build does not read, offers both remedies, and claims neither that a module takes `cx` nor that
 * it names atoms, and that nothing in the error offers a `keepFor` or `cxModules` entry. The caller
 * asserts the first remedy on it.
 */
export function onlyTakeLineOf(
  error: string | undefined,
  label: string,
  specifier: string,
): string {
  const line = takeLine(error, label, specifier)

  expect(line, error ?? 'the build was green, with no error').toBeDefined()
  expect(line, error).toContain(READS)
  expect(line).toContain(ESCAPE)
  expect(line).not.toMatch(/\bcx\b|atoms? named/u)
  expect(error).not.toMatch(/imports? cx|modules? import/u)
  expect(error).not.toContain("Import cx from '@navecss/core/cx' directly")
  expect(error).not.toContain('keepFor: {')
  expect(error).not.toContain('cxModules: [')
  return line ?? 'no line for the take'
}

/**
 * `@acme/ui` with a manifest of `fields` over `ACME`'s files.
 */
export function acmeWith(
  fields: Record<string, unknown>,
  files: Record<string, string> = {},
): Record<string, string> {
  return {
    ...ACME,
    'package.json': JSON.stringify({
      name: '@acme/ui',
      version: '1.0.0',
      type: 'module',
      main: './index.js',
      dependencies: { '@navecss/core': '*' },
      ...fields,
    }),
    ...files,
  }
}

/**
 * `name`'s files: a manifest with `main` as its entry and `fields` beside it, over `files`. It
 * declares `@navecss/core` unless `fields` says otherwise.
 */
export function declaring(
  name: string,
  main: string,
  files: Record<string, string>,
  fields?: Record<string, unknown>,
): Record<string, string> {
  return {
    'package.json': JSON.stringify({
      name,
      version: '1.0.0',
      type: 'module',
      main,
      ...(fields ?? { dependencies: { '@navecss/core': '*' } }),
    }),
    ...files,
  }
}

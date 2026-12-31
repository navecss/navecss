/**
 * A real-build app with symbolic links to files in the directories the plugin declares, such as
 * a `CLAUDE.md` that leads to `AGENTS.md`: webpack reads a declared directory whole, follows each
 * link as a directory, and records nothing about the stylesheet when one leads to a file.
 */
import {
  cpSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'

import type { NextApp } from './next-app.ts'
import type { Cell } from './next-cells.ts'

import { createNextApp } from './next-app.ts'
import { nextRootOf } from './next-cells.ts'
import { PACKAGE_ROOT } from './next-process.ts'

/**
 * Where a link is: at the app's root, in `app/`, in `lib/` beside an imported module, in a linked
 * workspace package, or a page that is itself a link to a file outside the app.
 */
export type LinkPlace = 'app' | 'lib' | 'package' | 'page' | 'root'

export interface LinkedApp extends NextApp {
  /**
   * Writes the page `app/linked/page.jsx` leads to, which calls `cx(<atom>)`.
   */
  readonly writeLinkedPage: (atom: string) => void
  /**
   * Writes the workspace package's only module, which calls `cx(<atom>)`.
   */
  readonly writePackage: (atom: string) => void
}

/**
 * The text of a module whose default export renders `cx(<atom>)`.
 */
export function component(name: string, atom: string): string {
  return `import { cx } from '@navecss/core/cx'\n\nexport default function ${name}() {\n  return <div className={cx('${atom}')} />\n}\n`
}

const PAGE = `import Ui from '@acme/ui'

import Box from '../lib/box'

export default function Page() {
  return (
    <>
      <Box />
      <Ui />
    </>
  )
}
`

/**
 * Each place's link: what it leads to and where it is, relative to the app's directory.
 */
const LINKS: Record<LinkPlace, readonly [target: string, at: string]> = {
  app: ['AGENTS.md', 'app/CLAUDE.md'],
  lib: ['real.mjs', 'lib/linked.mjs'],
  package: ['AGENTS.md', '../../packages/ui/CLAUDE.md'],
  page: ['../../../../shared/linked.jsx', 'app/linked/page.jsx'],
  root: ['AGENTS.md', 'CLAUDE.md'],
}

/**
 * Creates the app on the cell's Next.js: a page that renders `lib/box.jsx` (`cx('gap')`) and the
 * workspace package `@acme/ui` (`cx('block')`), and a link to a file in each of `places`.
 * @param cell The Next.js version and bundler.
 * @param places Where the links are.
 * @param nextConfig The text of `next.config.mjs`; `withNave({})` when omitted.
 */
export async function createLinkedApp(
  cell: Cell,
  places: readonly LinkPlace[],
  nextConfig?: string,
): Promise<LinkedApp> {
  const app = createNextApp(nextConfig, { nextRoot: await nextRootOf(cell) })
  const writeAtTop = (file: string, text: string): void => {
    const target = path.join(app.top, file)
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, text)
  }
  const writePackage = (atom: string): void =>
    writeAtTop('packages/ui/index.jsx', component('Ui', atom))
  const writeLinkedPage = (atom: string): void =>
    writeAtTop('shared/linked.jsx', component('Linked', atom))
  writeAtTop(
    'packages/ui/package.json',
    JSON.stringify({ name: '@acme/ui', version: '1.0.0', exports: './index.jsx' }),
  )
  writeAtTop('packages/ui/AGENTS.md', 'notes\n')
  writePackage('block')
  writeLinkedPage('flex')
  app.write({
    'AGENTS.md': 'notes\n',
    'app/AGENTS.md': 'notes\n',
    'app/page.jsx': PAGE,
    'lib/box.jsx': component('Box', 'gap'),
    'lib/real.mjs': 'export const x = 1\n',
  })
  const link = (target: string, at: string): void => {
    mkdirSync(path.dirname(path.join(app.dir, at)), { recursive: true })
    symlinkSync(target, path.join(app.dir, at))
  }
  link('../../../../packages/ui', 'node_modules/@acme/ui')
  for (const place of places) link(...LINKS[place])
  return { ...app, writeLinkedPage, writePackage }
}

/**
 * The modification time of the record the plugin left under `.next/cache`.
 */
export function recordTime(app: NextApp): number {
  return statSync(path.join(app.dir, '.next/cache/navecss-prune.json')).mtimeMs
}

/**
 * The one call through which the built wrapper changes webpack's config.
 */
const WRAPPER_CALL = /\w+\(result, webpack, [^;]+\);/u

/**
 * Replaces the app's `@navecss/prune` with a real directory holding the built package, its
 * `package.json` saying `version`, as a package manager installs a release. Returns the directory.
 */
export function installPackageCopy(app: NextApp, version: string): string {
  const at = path.join(app.dir, 'node_modules/@navecss/prune')
  rmSync(at, { recursive: true, force: true })
  for (const built of ['dist', 'cjs']) {
    cpSync(path.join(PACKAGE_ROOT, built), path.join(at, built), { recursive: true })
  }
  const manifest = JSON.parse(
    readFileSync(path.join(PACKAGE_ROOT, 'package.json'), 'utf8'),
  ) as object
  writeFileSync(path.join(at, 'package.json'), JSON.stringify({ ...manifest, version }))
  return at
}

/**
 * Installs a copy as `installPackageCopy` does, whose wrapper leaves webpack's config as it is,
 * like a release from before the wrapper changed it.
 */
export function installPackageLeavingWebpackAlone(app: NextApp, version: string): void {
  const file = path.join(installPackageCopy(app, version), 'dist/with-nave.js')
  const text = readFileSync(file, 'utf8')
  const without = text.replace(WRAPPER_CALL, 'void 0;')
  if (without === text) throw new Error(`no call to remove in ${file}`)
  writeFileSync(file, without)
}

/**
 * Installs a copy as `installPackageCopy` does, with the one `from` in its built `file` replaced by
 * `to`.
 */
export function installPackageWith(
  app: NextApp,
  { file, from, to }: { readonly file: string; readonly from: string; readonly to: string },
): void {
  const at = path.join(installPackageCopy(app, '0.0.0'), 'dist', file)
  const parts = readFileSync(at, 'utf8').split(from)
  if (parts.length !== 2) throw new Error(`${parts.length - 1} times ${from} in ${at}`)
  writeFileSync(at, parts.join(to))
}

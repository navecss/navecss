/**
 * What the plugin declares for a name the bundler does not read through the directory above it. On
 * webpack that is a file in a package folder of `node_modules`, of which webpack reads only the
 * name and the version in its `package.json`; on Turbopack it is `.well-known`, since from Next.js
 * 16.4 on `next dev` leaves names that start with a dot out of what it watches in a directory.
 */
import { mkdirSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { findEntries } from '../src/entries.ts'
import { dependencyMessages } from '../src/messages.ts'
import { rendering } from './helpers/linked-entries.ts'
import { makeProject, registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()

/**
 * What is declared for `file` of the project in `dir`, when each folder pages are looked for in,
 * and the whole project, is declared.
 */
function declaredFor(
  dir: string,
  { files = [], isWebpack }: { readonly files?: readonly string[]; readonly isWebpack: boolean },
): { readonly directories: string[]; readonly files: string[] } {
  const { directories, linkedFolders } = findEntries(dir)
  const messages = dependencyMessages({
    root: dir,
    linkedFolders,
    parent: undefined,
    isWebpack,
    files: files.map((file) => path.join(dir, file)),
    directories: [...directories, { path: dir, glob: '*' }],
  })
  const relative = (place: unknown): string => path.relative(dir, String(place))
  return {
    files: messages.flatMap((one) => (one.type === 'dependency' ? [relative(one.file)] : [])),
    directories: messages.flatMap((one) =>
      one.type === 'dir-dependency' ? [`${relative(one.dir)} ${String(one.glob)}`] : [],
    ),
  }
}

const PACKAGE_FOLDERS = [
  ['app/node_modules/x', 'app/node_modules/x/page.js'],
  ['app/node_modules/x', 'app/node_modules/x/in/look.js'],
  ['app/node_modules/@s/x', 'app/node_modules/@s/x/page.js'],
  ['pages/node_modules/d', 'pages/node_modules/d/y.js'],
  ['lib/node_modules/h', 'lib/node_modules/h/look.js'],
  ['node_modules/x', 'node_modules/x/look.js'],
  ['node_modules/x/node_modules/h', 'node_modules/x/node_modules/h/look.js'],
] as const

const NAMED = JSON.stringify({ name: 'x', version: '1.0.0' })

describe('on webpack, a file in a package folder of node_modules', () => {
  const webpack = { isWebpack: true }

  it.each(PACKAGE_FOLDERS)(
    'AC-nextjs-used-atoms-46: not a package: %s has no package.json, or one that gives no name, and %s is named',
    (folder, file) => {
      const bare = makeProject({ [file]: '' })
      const nameless = makeProject({
        [file]: '',
        [`${folder}/package.json`]: '{"version":"1.0.0"}',
      })
      const broken = makeProject({ [file]: '', [`${folder}/package.json`]: '{' })

      for (const { dir } of [bare, nameless, broken]) {
        expect(declaredFor(dir, { ...webpack, files: [file] }).files).toEqual([file])
      }
    },
  )

  it('AC-nextjs-used-atoms-46: not a package: a name only in a folder below does not make it one', () => {
    const file = 'app/node_modules/x/in/look.js'
    const { dir } = makeProject({ [file]: '', 'app/node_modules/x/in/package.json': NAMED })

    expect(declaredFor(dir, { ...webpack, files: [file] }).files).toEqual([file])
  })

  it.each(PACKAGE_FOLDERS)(
    'AC-nextjs-used-atoms-46: a package: %s has a package.json with a name, and %s is not named',
    (folder, file) => {
      const { dir } = makeProject({ [file]: '', [`${folder}/package.json`]: NAMED })

      expect(declaredFor(dir, { ...webpack, files: [file] }).files).toEqual([])
    },
  )

  it.each([
    ['directly in node_modules', 'pages/node_modules/z.js'],
    ['in a scope and no package', 'pages/node_modules/@s/z.js'],
    ['in a folder no package can be named after', 'pages/node_modules/x@1/z.js'],
  ])(
    'AC-nextjs-used-atoms-46: %s, %s is not named: webpack reads it through the directory',
    (_what, file) => {
      const { dir } = makeProject({ [file]: '' })

      expect(declaredFor(dir, { ...webpack, files: [file] }).files).toEqual([])
    },
  )
})

const PAGES = {
  'app/page.jsx': rendering('flex'),
  'app/shop/page.jsx': rendering('grid'),
  'app/node_modules/n/page.js': '',
  'pages/in/y.jsx': rendering('gap'),
}
const inOrder = (lines: readonly string[]): string[] => lines.toSorted((a, b) => a.localeCompare(b))
const wellKnownOf = (directories: readonly string[]): string[] =>
  inOrder(directories.filter((line) => line.includes('.well-known')))
const inApp = (directories: readonly string[]): string[] =>
  wellKnownOf(directories).filter((line) => line.startsWith('app/'))

describe('.well-known in a folder pages are looked for in', () => {
  const turbopack = { isWebpack: false }

  it.each([
    ['', 'src/'],
    ['src/', ''],
  ])(
    'AC-nextjs-used-atoms-46: no .well-known: with the pages under "%s", Turbopack is given it by name in each folder outside node_modules, and where a folder of pages can appear',
    (base, other) => {
      const { dir } = makeProject(
        Object.fromEntries(Object.entries(PAGES).map(([file, text]) => [`${base}${file}`, text])),
      )

      expect(wellKnownOf(declaredFor(dir, turbopack).directories)).toEqual(
        inOrder([
          `${base}app/.well-known **/*`,
          `${base}app/shop/.well-known **/*`,
          `${base}pages/.well-known **/*`,
          `${base}pages/in/.well-known **/*`,
          `${other}app/.well-known **/*`,
          `${other}pages/.well-known **/*`,
        ]),
      )
    },
  )

  it('AC-nextjs-used-atoms-46: .well-known there: it is declared once, as the folder it is', () => {
    const { dir } = makeProject({ 'app/.well-known/page.jsx': rendering('flex') })

    expect(inApp(declaredFor(dir, turbopack).directories)).toEqual([
      'app/.well-known **/*',
      'app/.well-known/.well-known **/*',
    ])
  })

  it('AC-nextjs-used-atoms-46: .well-known there as a link to a folder: only the folder it leads to is declared', () => {
    const { dir } = makeProject({ 'app/page.jsx': '', 'shared/page.jsx': rendering('flex') })
    symlinkSync('../shared', path.join(dir, 'app/.well-known'))

    const { directories } = declaredFor(dir, turbopack)
    expect(inApp(directories)).toEqual([])
    expect(directories).toContain('shared **/*')
  })

  it('AC-nextjs-used-atoms-46: a file of that name: none is declared', () => {
    const { dir } = makeProject({ 'app/page.jsx': '', 'app/.well-known': '' })

    expect(inApp(declaredFor(dir, turbopack).directories)).toEqual([])
  })

  it('AC-nextjs-used-atoms-46: a file where the folder of pages would be: none is declared below it', () => {
    const { dir } = makeProject({ 'app/page.jsx': '', pages: '' })

    const { directories } = declaredFor(dir, turbopack)
    expect(directories).toContain('app/.well-known **/*')
    expect(directories).not.toContain('pages/.well-known **/*')
  })

  it('AC-nextjs-used-atoms-46: webpack: no message names it', () => {
    const { dir } = makeProject(PAGES)
    mkdirSync(path.join(dir, 'pages/empty'))

    const { directories, files } = declaredFor(dir, { files: Object.keys(PAGES), isWebpack: true })
    expect(wellKnownOf([...directories, ...files])).toEqual([])
  })
})

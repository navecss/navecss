/**
 * AC-used-atoms-52 row 61 for a package linked under two names: the answer for a package is read
 * under the name it is asked about, so a name `keepFor` lists is judged as listed whichever other
 * name reached the same directory first, one that neither lists nor declares core is judged not to
 * use Nave, and a package that declares both names is walked under each of them.
 */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { isUsingNave, judgeOf } from '../src/vite-consumer-packages.ts'
import { CREATE_REQUIRE, onlyTakeLineOf, REMEDY } from './helpers/create-require-rows.ts'
import {
  addPackage,
  appFiles,
  atomLayerAtoms,
  atoms,
  buildUsed,
  type Built,
  makeUsedApp,
} from './helpers/used-atoms-app.ts'
import { IMPORT } from './helpers/used-atoms-rows.ts'

const KEEP = { '@acme/ui': [] }
const FILES = {
  'index.js': "export { Menu } from './menu.js'\n",
  'menu.js': `${IMPORT}export const Menu = () => cx('flex')\n`,
  'cn.js': "export { cx as cn } from '@navecss/core/cx'\n",
}

/**
 * A scratch project whose `node_modules` holds `@acme/ui`, which declares nothing, and `alias-ui`,
 * a link to the same directory, and `holder`, which declares the listed name and then the alias.
 */
function layOut(root: string): { alias: string; holder: string; listed: string } {
  const modules = path.join(root, 'node_modules')
  const listed = path.join(modules, '@acme/ui')
  const holder = path.join(modules, 'holder')
  mkdirSync(listed, { recursive: true })
  mkdirSync(holder, { recursive: true })
  writeFileSync(path.join(listed, 'package.json'), JSON.stringify({ name: '@acme/ui' }))
  writeFileSync(
    path.join(holder, 'package.json'),
    JSON.stringify({ name: 'holder', dependencies: { '@acme/ui': '*', 'alias-ui': '*' } }),
  )
  symlinkSync(listed, path.join(modules, 'alias-ui'), 'dir')
  return { alias: path.join(modules, 'alias-ui'), holder, listed }
}

/**
 * Runs `check` over a scratch project laid out by `layOut`, then removes it.
 */
async function inProject(
  check: (where: ReturnType<typeof layOut>, root: string) => Promise<void>,
): Promise<void> {
  const root = mkdtempSync(path.join(tmpdir(), 'nave-names-'))
  try {
    await check(layOut(root), root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

/**
 * Builds an application whose `src/App.ts` takes each of `specifiers` through `createRequire()`,
 * over `@acme/ui` (listed, declaring nothing) and `alias-ui`, a link to it.
 */
async function buildTaking(specifiers: readonly string[]): Promise<Built> {
  const takes = specifiers.map(
    (specifier, at) => `const t${at} = createRequire(import.meta.url)('${specifier}')\n`,
  )
  const app = makeUsedApp(
    appFiles(
      {
        'src/App.ts': `import { Menu } from '@acme/ui'\n${CREATE_REQUIRE}${takes.join('')}export const A = [Menu]\n`,
      },
      ['src/App.ts'],
    ),
  )
  addPackage(app, '@acme/ui', FILES, false)
  symlinkSync(
    path.join(app.root, 'node_modules/@acme/ui'),
    path.join(app.root, 'node_modules/alias-ui'),
    'dir',
  )
  try {
    return await buildUsed(app, { options: { keepFor: KEEP } })
  } finally {
    app.dispose()
  }
}

describe('AC-used-atoms-52 - row 61: one package directory under two names', () => {
  it('the name keepFor lists uses Nave when the unlisted name linking the same directory was judged first', () =>
    inProject(async ({ alias, listed }, root) => {
      const judge = judgeOf(KEEP, root)

      expect(await isUsingNave(judge, { name: 'alias-ui', directory: alias })).toBe(false)
      expect(await isUsingNave(judge, { name: '@acme/ui', directory: listed })).toBe(true)
    }))

  it('the unlisted name, which declares no core, does not use Nave when the listed name linking the same directory was judged first', () =>
    inProject(async ({ alias, listed }, root) => {
      const judge = judgeOf(KEEP, root)

      expect(await isUsingNave(judge, { name: '@acme/ui', directory: listed })).toBe(true)
      expect(await isUsingNave(judge, { name: 'alias-ui', directory: alias })).toBe(false)
    }))

  it('the name keepFor lists uses Nave when it is judged alone', () =>
    inProject(async ({ listed }, root) => {
      expect(await isUsingNave(judgeOf(KEEP, root), { name: '@acme/ui', directory: listed })).toBe(
        true,
      )
    }))

  it('the unlisted name, which declares no core, does not use Nave when it is judged alone', () =>
    inProject(async ({ alias }, root) => {
      expect(await isUsingNave(judgeOf(KEEP, root), { name: 'alias-ui', directory: alias })).toBe(
        false,
      )
    }))

  it('a package that declares the listed name and then the unlisted one linking the same directory uses Nave', () =>
    inProject(async ({ holder }, root) => {
      expect(await isUsingNave(judgeOf(KEEP, root), { name: 'holder', directory: holder })).toBe(
        true,
      )
    }))
})

describe('AC-used-atoms-52 - row 61: a build whose takes name one package directory two ways', () => {
  it.each([
    ['the unlisted name first', ['alias-ui/cn.js', '@acme/ui/cn.js']],
    ['the listed name first', ['@acme/ui/cn.js', 'alias-ui/cn.js']],
  ] as const)(
    'takes of both names, written with %s, fail naming the listed specifier alone',
    async (_, specifiers) => {
      const built = await buildTaking(specifiers)

      expect(onlyTakeLineOf(built.error, 'src/App.ts', '@acme/ui/cn.js')).toContain(REMEDY)
    },
  )

  it('a take of the unlisted name alone builds green and ships the listed package’s atoms', async () => {
    const built = await buildTaking(['alias-ui/cn.js'])

    expect(built.error).toBeUndefined()
    expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
  })
})

/**
 * A route manifest file of the project's own that the check cannot read as data, for any reason, is
 * named in one warning per build, whether or not another route registers all seven of Nave's
 * layers, and the routes it holds are not checked. Every shape the reader refuses is planted in one
 * file of a real-shaped build, beside a route that reads and registers all seven.
 */
import { chmodSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { Printed } from './helpers/hook-run.ts'
import type { KeyShape, RouteSpec } from './helpers/layer-order-next.ts'
import type { Project } from './helpers/project.ts'
import type { Variant } from './layer-order-next-variant.ts'

import * as texts from '../src/layer-order-texts.ts'
import {
  goodRoute,
  LAYERS_FILE,
  nextBuild,
  OVERRIDES_FILE,
  PLAIN_FILE,
  routeListing,
  runOrderCheck,
  SHAPES,
  SILENT,
} from './helpers/layer-order-next.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'
import { loadVariant, removeVariants } from './layer-order-next-variant.ts'

registerIsolation()
registerParity()

afterAll(removeVariants)

const ONE_PROBLEM = 'Nave stopped the build: 1 problem, listed above.'
const BUILD_LEVEL = /the layer order could not be read for Next\.js 16\.2\.0/u
const MANIFEST = 'page_client-reference-manifest.js'
const SHOP_FILE = `server/app/shop/${MANIFEST}`
const OK_FILE = `server/app/ok/${MANIFEST}`
const INVERTED = [OVERRIDES_FILE, LAYERS_FILE]
const TURBOPACK_OPENING = '(() => {\n'
const FIRST_PATH = `"${OVERRIDES_FILE}"`

/**
 * The text of a manifest file as a shape the reader refuses, or as a shape it reads.
 */
type Change = (text: string) => string

/**
 * The text with `statement` ahead of the assignments, inside the function Turbopack wraps them in.
 */
function withStatement(text: string, statement: string): string {
  return text.startsWith(TURBOPACK_OPENING)
    ? `${TURBOPACK_OPENING}${statement}\n${text.slice(TURBOPACK_OPENING.length)}`
    : `${statement}\n${text}`
}

/**
 * The text with its first listed path replaced by `value`, an expression, after `declaration`.
 */
function valued(declaration: string, value: string): Change {
  return (text) =>
    withStatement(
      text.replace(FIRST_PATH, () => value),
      declaration,
    )
}

/**
 * The text with `find` replaced by `replacement`, once, and an error when it is not there.
 */
function replaced(find: string, replacement: string): Change {
  return (text) => {
    if (!text.includes(find)) throw new Error(`the manifest holds no ${find}`)
    return text.replace(find, () => replacement)
  }
}

/**
 * Every shape the reader refuses, named as the file holds it. A name declared with `names` is a
 * constant of the script.
 */
const REFUSED: readonly (readonly [string, Change])[] = [
  ['a spread in the manifest', replaced('= {"moduleLoading"', '= {...{},"moduleLoading"')],
  ['a spread in entryCSSFiles', replaced('"entryCSSFiles":{', '"entryCSSFiles":{...{},')],
  ['a spread in a list', replaced('[{"path"', '[...[],{"path"')],
  ['a computed key', replaced('"entryCSSFiles":', '["entryCSSFiles"]:')],
  ['a template literal', replaced(FIRST_PATH, `\`${OVERRIDES_FILE}\``)],
  ['a call in a list', replaced(FIRST_PATH, `String(${FIRST_PATH})`)],
  ['a reassigned let', (text) => withStatement(text, 'let name = "a"; name = "b";')],
  ['a mutated const', (text) => withStatement(text, 'const kept = ["a"]; kept[0] = "b";')],
  ['a negative index', valued(`const names = [${FIRST_PATH}];`, 'names[-1]')],
  ['a string index', valued(`const names = [${FIRST_PATH}];`, 'names["0"]')],
  ['an index past the end', valued(`const names = [${FIRST_PATH}];`, 'names[1]')],
  ['a fractional index', valued(`const names = [${FIRST_PATH}];`, 'names[0.5]')],
  ['a + of numbers', replaced(FIRST_PATH, '1 + 2')],
  ['a var constant', valued('var base = "static/chunks/";', 'base + "overrides.css"')],
  ['a regular expression', replaced(FIRST_PATH, '/overrides/')],
  ['a trailing statement', (text) => `${text}\nsideEffect();\n`],
  [
    'a function that is not an arrow',
    (text) =>
      text.startsWith(TURBOPACK_OPENING)
        ? text.replace('(() => {', '(function () {')
        : `(function () {\n${text}\n})()\n`,
  ],
  [
    'an arrow function that is not called',
    (text) =>
      text.startsWith(TURBOPACK_OPENING) ? text.replace('})()', '})') : `(() => {\n${text}\n})\n`,
  ],
  ['a directive prologue', (text) => `"use strict";\n${text}`],
  ['entryCSSFiles set twice', replaced('"entryCSSFiles":', '"entryCSSFiles":{},"entryCSSFiles":')],
  [
    'a const declared twice',
    (text) => withStatement(text, 'const twice = "a"; const twice = "b";'),
  ],
]

/**
 * The manifest file of a route, relative to the project.
 */
function manifestPath(project: Project, dir: string): string {
  return path.join(project.dir, '.next/server/app', dir, MANIFEST)
}

/**
 * Rewrites the manifest file of the route at `dir`.
 */
function change(project: Project, dir: string, how: Change): void {
  const file = manifestPath(project, dir)
  writeFileSync(file, how(readFileSync(file, 'utf8')))
}

/**
 * How the table plants the shape of that name.
 */
function tableRow(name: string): Change {
  return REFUSED.find(([title]) => title === name)![1]
}

const routesOf = (...own: RouteSpec[]): RouteSpec[] => [goodRoute('ok'), ...own]
const shop = (): RouteSpec => routeListing('shop', INVERTED)

describe('AC-layer-order-guard-15: a manifest file the check cannot read is named', () => {
  describe.each(SHAPES)('%s keys', (shape) => {
    it('control: every file read prints no such warning, and the inverted route stops the build', async () => {
      const project = await nextBuild({ shape, routes: routesOf(shop()) })
      const printed = await runOrderCheck(project)

      expect(printed.error?.message).toBe(ONE_PROBLEM)
      expect(printed.errors[0]).toContain('route /shop ')
      expect(printed.warnings).toEqual([])
    })

    it.each(REFUSED)(
      'AC-layer-order-guard-15: %s refuses the file, which one warning names, and nothing is stopped',
      async (_name, how) => {
        const project = await nextBuild({ shape, routes: routesOf(shop()) })
        change(project, 'shop', how)
        const printed = await runOrderCheck(project)

        expect(printed.error).toBeUndefined()
        expect(printed.errors).toEqual([])
        expect(printed.warnings).toHaveLength(1)
        expect(printed.warnings[0]).toContain(SHOP_FILE)
        expect(printed.warnings[0]).not.toContain(OK_FILE)
        expect(printed.warnings[0]).toBe(
          texts.nextUnreadableManifest([SHOP_FILE], '.next', '16.2.0'),
        )
      },
    )

    it('AC-layer-order-guard-15: a file that does not parse is named', async () => {
      const project = await nextBuild({ shape, routes: routesOf(shop()) })
      change(project, 'shop', () => 'not a script (\n')
      const printed = await runOrderCheck(project)

      expect(printed.error).toBeUndefined()
      expect(printed.warnings).toHaveLength(1)
      expect(printed.warnings[0]).toBe(texts.nextUnreadableManifest([SHOP_FILE], '.next', '16.2.0'))
    })

    it('AC-layer-order-guard-15: a page’s file that reads cleanly and sets no page is named', async () => {
      const project = await nextBuild({ shape, routes: routesOf(shop()) })
      change(
        project,
        'shop',
        () =>
          'globalThis.__RSC_MANIFEST=(globalThis.__RSC_MANIFEST||{});globalThis.__RSC_MANIFEST["/api/route"]={"entryCSSFiles":{}};',
      )

      expect(await runOrderCheck(project)).toEqual({
        ...SILENT,
        warnings: [texts.nextUnreadableManifest([SHOP_FILE], '.next', '16.2.0')],
      })
    })

    it('AC-layer-order-guard-15: one file read and one refused, the refused file is named and an inversion in the read route still stops the build', async () => {
      const routes = [routeListing('one', INVERTED), routeListing('two', [PLAIN_FILE])]
      const project = await nextBuild({ shape, routes })
      change(project, 'two', replaced('= {"moduleLoading"', '= {...{},"moduleLoading"'))
      const printed = await runOrderCheck(project)

      expect(printed.error?.message).toBe(ONE_PROBLEM)
      expect(printed.errors).toHaveLength(1)
      expect(printed.errors[0]).toContain('route /one ')
      expect(printed.warnings).toHaveLength(1)
      expect(printed.warnings[0]).toContain(`server/app/two/${MANIFEST}`)
      expect(printed.warnings[0]).not.toContain(`server/app/one/${MANIFEST}`)
    })

    it('AC-layer-order-guard-15: two refused files are one warning that names both', async () => {
      const routes = routesOf(routeListing('one', INVERTED), routeListing('two', INVERTED))
      const project = await nextBuild({ shape, routes })
      const spread = replaced('= {"moduleLoading"', '= {...{},"moduleLoading"')
      change(project, 'one', spread)
      change(project, 'two', spread)
      const printed = await runOrderCheck(project)

      expect(printed.error).toBeUndefined()
      expect(printed.warnings).toHaveLength(1)
      expect(printed.warnings[0]).toContain(`server/app/one/${MANIFEST}`)
      expect(printed.warnings[0]).toContain(`server/app/two/${MANIFEST}`)
      expect(printed.warnings[0]).toBe(
        texts.nextUnreadableManifest(
          [`server/app/one/${MANIFEST}`, `server/app/two/${MANIFEST}`],
          '.next',
          '16.2.0',
        ),
      )
    })

    it('AC-layer-order-guard-15: a build whose only own file is refused prints this warning and the build-level one, which are both true', async () => {
      const project = await nextBuild({ shape, routes: [shop()] })
      change(project, 'shop', replaced('= {"moduleLoading"', '= {...{},"moduleLoading"'))
      const printed = await runOrderCheck(project)

      expect(printed.error).toBeUndefined()
      expect(printed.warnings).toHaveLength(2)
      expect(printed.warnings[0]).toContain(SHOP_FILE)
      expect(printed.warnings[1]).toMatch(BUILD_LEVEL)
    })

    it('AC-layer-order-guard-15: a refused file of Next.js’s own route is not named', async () => {
      const project = await nextBuild({
        shape,
        routes: [goodRoute('ok'), routeListing('_not-found', [PLAIN_FILE])],
      })
      change(project, '_not-found', replaced('= {"moduleLoading"', '= {...{},"moduleLoading"'))

      expect(await runOrderCheck(project)).toEqual(SILENT)
    })

    it.skipIf(process.getuid?.() === 0)(
      'AC-layer-order-guard-15: a file the process may not open is named',
      async () => {
        const project = await nextBuild({ shape, routes: routesOf(shop()) })
        const file = manifestPath(project, 'shop')
        chmodSync(file, 0o000)
        try {
          const printed = await runOrderCheck(project)

          expect(printed.error).toBeUndefined()
          expect(printed.warnings).toHaveLength(1)
          expect(printed.warnings[0]).toContain(SHOP_FILE)
        } finally {
          chmodSync(file, 0o644)
        }
      },
    )
  })
})

describe('AC-layer-order-guard-15: the scratch checks that change what a refused file does', () => {
  const variants = new Map<string, Variant>()

  beforeAll(async () => {
    variants.set(
      'F-silent-file',
      await loadVariant({
        'layer-order': [
          [
            'if (unread.length > 0) warnings.push(nextUnreadableManifest(unread, distDir, version))',
            'void unread',
          ],
        ],
      }),
    )
    variants.set(
      'M-spread',
      await loadVariant({
        'layer-order-manifest-data': [
          [
            "if (property.type !== 'Property') return refuse()",
            "if (property.type !== 'Property') return ['', { type: 'ArrayExpression', elements: [] } as never]",
          ],
        ],
      }),
    )
    variants.set(
      'M-first-key',
      await loadVariant({
        'layer-order-manifest-data': [
          [
            'if (new Set(pairs.map(([key]) => key)).size !== pairs.length) return refuse()',
            'void pairs',
          ],
        ],
      }),
    )
    variants.set(
      'M-redeclare',
      await loadVariant({
        'layer-order-manifest-data': [['if (constants.has(id.name)) return refuse()', '']],
      }),
    )
  })

  /**
   * Runs the scratch copy `name` of the check on the build with `how` planted in the shop's file.
   */
  async function mutantOn(name: string, shape: KeyShape, how: Change): Promise<Printed> {
    const project = await nextBuild({ shape, routes: routesOf(shop()) })
    change(project, 'shop', how)
    return await runOrderCheck(project, {}, variants.get(name)!.checkBuild)
  }

  describe.each(SHAPES)('%s keys', (shape) => {
    it('F-silent-file: a check that drops the warning prints nothing for a refused file, which the table reds', async () => {
      const printed = await mutantOn('F-silent-file', shape, tableRow('a spread in the manifest'))

      expect(printed.warnings).toEqual([])
    })

    it('M-spread: a reader that skips a spread property reads the file, which the table reds', async () => {
      for (const name of ['a spread in the manifest', 'a spread in entryCSSFiles']) {
        const printed = await mutantOn('M-spread', shape, tableRow(name))

        expect(printed.warnings, name).toEqual([])
      }
    })

    it('M-first-key: a reader that takes the first of two entryCSSFiles reads the file, which the table reds', async () => {
      const printed = await mutantOn('M-first-key', shape, tableRow('entryCSSFiles set twice'))

      expect(printed.warnings).toEqual([])
    })

    it('M-redeclare: a reader that takes a const declared twice reads the file, which the table reds', async () => {
      const printed = await mutantOn('M-redeclare', shape, tableRow('a const declared twice'))

      expect(printed.warnings).toEqual([])
    })
  })
})

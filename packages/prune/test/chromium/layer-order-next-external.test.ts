/* eslint-disable no-console, vitest/no-conditional-expect -- a row records what each cell measured in the test output, and some assertions hold on one bundler only */
import { replayLayerOrder } from '@navecss/core/collect'
/**
 * A stylesheet from another site on the App Router, in real builds on the four cells, read in
 * Chromium: AC-layer-order-guard-44 (an external `@import` ahead of Nave's layers, and the `<link>`
 * fix), AC-layer-order-guard-45 (an `@import` the bundler moves after rules) and
 * AC-layer-order-guard-35 (the READMEs' "measured on" sentences against what the cells resolve and
 * these fixtures measure). The other site is a local HTTP server at `http://127.0.0.1:<port>`
 * answering `/ext.css` with `@layer overrides;` and counting its requests; to a build that URL is
 * another site's.
 *
 * The probe of these rows is `#probe-o` alone: the external stylesheet registers `overrides` and
 * nothing else, so when it comes first `overrides` falls below the atomic layer and the probe
 * computes `none`, while `#probe-c` (in `components.consumer`) still computes `block`.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

import type { ExternalFixture, ExternalSheet } from '../helpers/layer-order-next-apps-external.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { HAS_CHROMIUM } from '../helpers/chromium.ts'
import { displayAt, oracleOf } from '../helpers/layer-order-next-apps-browser.ts'
import {
  externalFiles,
  serveExternal,
  sixRouteFiles,
} from '../helpers/layer-order-next-apps-external.ts'
import { textsOf } from '../helpers/layer-order-next-apps-readers.ts'
import { checkLines, linkedSheets, WITH_NAVE } from '../helpers/layer-order-next-apps.ts'
import { measure, recipeOf } from '../helpers/layer-order-recipe.ts'
import { CORE_ROOT, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { FLOOR_VERSION } from '../helpers/next-floor.ts'
import { NEXT_ROOT, PACKAGE_ROOT } from '../helpers/next-process.ts'
import { createUnorderedApp } from '../helpers/unordered-app.ts'
import { headingsOf, readmeOf, sectionOf } from '../support/readme.ts'

const TIMEOUT = 900_000
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')
const suffix = SKIP === undefined ? '' : ` (skipped: ${SKIP})`

const started: Promise<ExternalSheet> | undefined = SKIP === undefined ? serveExternal() : undefined

/**
 * The server standing in for the other site, started once for the file.
 */
function externalSheet(): Promise<ExternalSheet> {
  if (started === undefined) throw new Error('the external stylesheet server is not started')
  return started
}

afterAll(async () => {
  const sheet = await started
  await sheet?.stop()
})

interface External {
  readonly code: number | null
  /**
   * How many times the server answered while the browser loaded the page.
   */
  readonly browserFetches: number
  /**
   * The index of the external `@import` in the first stylesheet of the route, or -1 when that
   * stylesheet has none.
   */
  readonly importAt: number
  readonly lines: readonly string[]
  readonly output: string
  /**
   * `inverted` when the overrides probe computes `none`, `holds` when both probes compute `block`.
   */
  readonly verdict: 'holds' | 'inverted'
  /**
   * The route's stylesheets in the order the HTML links them.
   */
  readonly texts: readonly { css: string; stylesheet: string }[]
  readonly url: string
}

const measured = new Map<string, Promise<External>>()

/**
 * Builds the fixture under `withNave()`, serves it and loads `/` in Chromium.
 */
function measureExternal(cell: Cell, name: ExternalFixture | 'six'): Promise<External> {
  const key = `${cell.name}|${name}`
  let result = measured.get(key)
  if (result === undefined) {
    result = (async () => {
      const external = await externalSheet()
      const app = createUnorderedApp(WITH_NAVE, { nextRoot: await nextRootOf(cell) })
      try {
        app.write(name === 'six' ? sixRouteFiles(external.url) : externalFiles(name, external.url))
        const run = await app.next(['build', ...cell.flags])
        const server = await app.start()
        try {
          const page = await server.get('/')
          const html = page.text
          external.reset()
          const display = await displayAt(server.origin, 'good', '/')
          const browserFetches = external.fetches()
          const texts = textsOf(app, linkedSheets(html))
          const importAt = texts[0]?.css.indexOf(external.url) ?? -1
          let verdict: 'holds' | 'inverted'
          if (display.overrides === 'none') verdict = 'inverted'
          else if (display.overrides === 'block' && display.consumer === 'block') verdict = 'holds'
          else {
            throw new Error(
              `${name} on ${cell.name}: overrides computes "${display.overrides}", consumer computes "${display.consumer}"`,
            )
          }
          return {
            code: run.code,
            browserFetches,
            importAt,
            lines: checkLines(run.output),
            output: run.output,
            texts,
            url: external.url,
            verdict,
          }
        } finally {
          await server.stop()
        }
      } finally {
        await app.remove()
      }
    })()
    measured.set(key, result)
  }
  return result
}

/**
 * Whether the `@import` of the external URL is the first thing of the route's first stylesheet.
 */
function isAtByteZero(run: External): boolean {
  return /^@import\s*(?:url\()?["']?http:\/\/127\.0\.0\.1/u.test(run.texts[0]?.css ?? '')
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-guard-44: an external @import on the App Router gets the <link> remedy, and the <link> fix holds${suffix}`,
  () => {
    for (const cell of cells()) {
      describe(`cell ${cell.name}`, () => {
        it(
          'AC-layer-order-guard-44: the one-route build keeps the @import at byte 0 of its single chunk, computes inverted, and passes with exactly one warning',
          async () => {
            const run = await measureExternal(cell, 'import-first')
            console.info(
              `AC-layer-order-guard-44 ${cell.name}: import-first: ${run.texts.length} stylesheet(s), @import at index ${run.importAt}, exit ${run.code}, ${run.lines.length} line(s) from the check, browser ${run.verdict}`,
            )
            expect(run.texts).toHaveLength(1)
            expect(isAtByteZero(run), run.texts[0]?.css.slice(0, 120)).toBe(true)
            expect(run.verdict).toBe('inverted')
            expect(run.code, run.output).toBe(0)
            expect(run.lines, run.output).toHaveLength(1)
            const [line] = run.lines
            expect(line).toContain(`/ (${run.url})`)
            expect(line).toContain('layer order was not checked on 1 App Router route')
            // The remedy: a <link> in the root layout's <head>, never the inline statement, and
            // not the missing-file warning's advice.
            expect(line).toContain('<link rel="stylesheet"')
            expect(line).toContain("root layout's <head>")
            expect(line).not.toContain('<style>')
            expect(line).not.toMatch(/next build again/iu)
            // Not the build-level warning: the route registers all seven behind the @import.
            expect(run.output).not.toContain('could not be read for Next.js')
          },
          TIMEOUT,
        )

        it(
          'AC-layer-order-guard-44: the six-route build, where the @import is in a chunk of its own after the one that registers all seven, passes without a warning for the route and computes holds',
          async () => {
            const run = await measureExternal(cell, 'six')
            const registering = run.texts.findIndex((text) => !text.css.includes(run.url))
            const importing = run.texts.findIndex((text) => text.css.includes(run.url))
            console.info(
              `AC-layer-order-guard-44 ${cell.name}: six routes: / links ${run.texts.length} stylesheet(s) [${run.texts.map((text) => text.stylesheet).join(', ')}], the @import is in #${importing}, the seven-name statement in #${registering}, exit ${run.code}, ${run.lines.length} line(s) from the check, browser ${run.verdict}`,
            )
            expect(run.code, run.output).toBe(0)
            // The premise: the @import landed in a chunk of its own, listed after the one that
            // registers all seven.
            expect(importing, 'a chunk with the @import').toBeGreaterThan(registering)
            expect(registering, 'a chunk with the layers').toBeGreaterThanOrEqual(0)
            expect(run.lines.filter((line) => line.includes(run.url))).toEqual([])
            expect(run.lines).toEqual([])
            expect(run.verdict).toBe('holds')
          },
          TIMEOUT,
        )

        for (const fix of ['link', 'link-precedence'] as const) {
          it(
            `AC-layer-order-guard-44: the external sheet loaded as a <link> in the root layout (${fix}) prints nothing, computes holds, and is fetched`,
            async () => {
              const run = await measureExternal(cell, fix)
              expect(run.code, run.output).toBe(0)
              expect(run.lines, run.output).toEqual([])
              expect(run.output).not.toMatch(/could not be read|was not checked/u)
              expect(run.verdict).toBe('holds')
              expect(run.browserFetches).toBeGreaterThanOrEqual(1)
            },
            TIMEOUT,
          )
        }

        it(
          'AC-layer-order-guard-44: control: with @navecss/core/layers imported first from JS the @import still comes first and the page computes inverted',
          async () => {
            const run = await measureExternal(cell, 'import-behind-js-first')
            expect(run.verdict).toBe('inverted')
            expect(isAtByteZero(run)).toBe(true)
          },
          TIMEOUT,
        )
      })
    }
  },
)

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-guard-45: an @import the bundler moves after rules is ignored by the reader, as it is by the browser${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-guard-45: ${cell.name}: ${cell.bundler === 'webpack' ? 'the @import is after the rules, the page holds, the sheet is fetched 0 times and nothing is printed' : 'the @import is hoisted above the statement, the page is inverted and the build warns'}`,
        async () => {
          const run = await measureExternal(cell, 'statement-first')
          const text = run.texts.map((sheet) => sheet.css).join('\n')
          const at = text.indexOf(run.url)
          console.info(
            `AC-layer-order-guard-45 ${cell.name}: the @import is at index ${at} of ${text.length} (byte 0 of the first stylesheet: ${isAtByteZero(run)}), browser ${run.verdict}, fetched ${run.browserFetches} time(s), ${run.lines.length} line(s) from the check`,
          )
          expect(run.code, run.output).toBe(0)
          const read = replayLayerOrder(run.texts.map((sheet) => ({ ...sheet })))
          if (cell.bundler === 'webpack') {
            expect(run.verdict).toBe('holds')
            expect(run.browserFetches).toBe(0)
            expect(run.lines, run.output).toEqual([])
            // The same file, a different position: after all seven, so the reader holds.
            expect(read.outcome).toBe('holds')
            expect(at).toBeGreaterThan(0)
          } else {
            expect(run.verdict).toBe('inverted')
            expect(run.lines, run.output).toHaveLength(1)
            expect(run.lines[0]).toContain(`/ (${run.url})`)
            expect(read.outcome).toBe('cannot-tell')
            expect(isAtByteZero(run)).toBe(true)
          }
        },
        TIMEOUT,
      )
    }
  },
)

/**
 * The paragraph of `section` of the README at `directory` that says where the recipe was measured,
 * or `undefined` when the README or the section has none.
 */
function measuredSentence(directory: string, title: string): string | undefined {
  const readme = readmeOf(directory)
  const headings = headingsOf(readme)
  if (headings.every((heading) => heading.title !== title)) return undefined
  const paragraph = sectionOf(readme, headings, title)
    .split(/\n\s*\n/u)
    .find((text) => /measured on/iu.test(text) && /Next\.js \d/u.test(text))
  return paragraph?.replaceAll(/\s+/gu, ' ').trim()
}

interface Claim {
  readonly bundlers: readonly string[]
  readonly exceptions: readonly string[]
  readonly versions: readonly string[]
}

/**
 * What a sentence claims: the versions it lists, the bundlers it names and the exceptions it
 * names after "except".
 */
function claimOf(sentence: string): Claim {
  const [measuredPart = '', exceptPart = ''] = sentence.split(/\bexcept\b/u, 2)
  const exceptions: string[] = []
  if (/opening\s+`?@import/u.test(exceptPart)) exceptions.push('opening-import')
  if (exceptPart.includes('another site')) exceptions.push('another-site')
  return {
    versions: [...new Set(sentence.match(/\d+\.\d+\.\d+/gu))].toSorted((a, b) =>
      a.localeCompare(b),
    ),
    bundlers: [
      ...new Set(measuredPart.match(/Turbopack|webpack/giu)?.map((name) => name.toLowerCase())),
    ].toSorted((a, b) => a.localeCompare(b)),
    exceptions,
  }
}

/**
 * The version of the `next` a cell resolves, read from its `next/package.json`.
 */
async function resolvedVersion(cell: Cell): Promise<string> {
  const manifest = path.join(await nextRootOf(cell), 'package.json')
  return (JSON.parse(readFileSync(manifest, 'utf8')) as { version: string }).version
}

/**
 * The browser's verdict on the cell for each fixture the "measured on" sentences speak for: the
 * check's App Router fixtures, the README's two App Router fences (Nave first in the root layout,
 * and a CSS Module restating the order), and a stylesheet from another site, imported first or
 * linked from the root layout.
 */
async function verdictsOn(cell: Cell): Promise<Map<string, string>> {
  const verdicts = new Map<string, string>()
  for (const fixture of ['bad', 'inline', 'prec', 'good', 'jsfirst'] as const) {
    const oracle = await oracleOf(cell, fixture)
    verdicts.set(fixture, oracle.verdict)
  }
  for (const fixture of ['import-first', 'module'] as const) {
    const fence = await measure(cell, fixture, recipeOf())
    verdicts.set(`fence ${fixture}`, fence.verdict)
  }
  for (const fixture of ['import-first', 'link', 'link-precedence'] as const) {
    const external = await measureExternal(cell, fixture)
    verdicts.set(`another site, ${fixture}`, external.verdict)
  }
  return verdicts
}

/**
 * The fixtures whose verdict is not the same on every cell, each with its verdict per cell.
 */
function differing(byCell: ReadonlyMap<string, ReadonlyMap<string, string>>): string[] {
  const fixtures = byCell.values().next().value?.keys().toArray() ?? []
  return fixtures.flatMap((fixture) => {
    const seen = [...byCell].map(([cell, verdicts]) => `${cell} ${verdicts.get(fixture)}`)
    const isSame = new Set(byCell.values().map((verdicts) => verdicts.get(fixture))).size === 1
    return isSame ? [] : [`${fixture}: ${seen.join(', ')}`]
  })
}

/**
 * The Next.js versions ADR 0003 names in its "(measured on ...)" parenthetical, or `undefined`.
 */
function adrVersions(): string[] | undefined {
  const adr = readFileSync(
    path.join(PACKAGE_ROOT, '../../docs/04-adr/0003-layer-cascade-contract.md'),
    'utf8',
  ).replaceAll(/\s+/gu, ' ')
  const parenthetical = /\(measured on Vite [^)]*Next\.js ([^)]*)\)/u.exec(adr)?.[1]
  return parenthetical === undefined
    ? undefined
    : [...new Set(parenthetical.match(/\d+\.\d+\.\d+/gu))].toSorted((a, b) => a.localeCompare(b))
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-guard-35: the READMEs' "measured on" sentences are what the cells resolve and the fixtures measure${suffix}`,
  () => {
    it('AC-layer-order-guard-35: control: a sentence naming 16.4.0, one dropping webpack, and one restoring "on 16.5.1 only" do not match the cells', async () => {
      const resolved = [FLOOR_VERSION, await resolvedVersion(cells(['newest'])[0]!)].toSorted(
        (a, b) => a.localeCompare(b),
      )
      const good = claimOf(
        `This was measured on Next.js ${resolved.join(' and ')}, on Turbopack and on webpack.`,
      )
      expect(good.versions).toEqual(resolved)
      expect(good.bundlers).toEqual(['turbopack', 'webpack'])
      expect(
        claimOf('This was measured on Next.js 16.2.0 and 16.4.0, on Turbopack and on webpack.')
          .versions,
      ).not.toEqual(resolved)
      expect(claimOf('This was measured on Next.js 16.2.0, on Turbopack.').bundlers).not.toEqual(
        good.bundlers,
      )
      expect(
        claimOf(
          `This was measured on Next.js ${resolved.join(' and ')}, on Turbopack and on webpack, except the stylesheet from another site, measured on 16.5.1 only.`,
        ).exceptions,
      ).not.toEqual([])
    })

    it("AC-layer-order-guard-35: ADR 0003's measured-on parenthetical names the versions the cells resolve", async () => {
      const resolved = [
        ...new Set(await Promise.all(cells().map((cell) => resolvedVersion(cell)))),
      ].toSorted((a, b) => a.localeCompare(b))
      expect(adrVersions()).toEqual(resolved)
    })

    const readmes: [string, string, string][] = [
      ["@navecss/core's README", CORE_ROOT, 'Layer order on Next.js'],
      ["@navecss/prune's README", PACKAGE_ROOT, 'Layer order'],
    ]
    for (const [name, directory, title] of readmes) {
      it(
        `AC-layer-order-guard-35: ${name}: its "measured on" sentence lists the versions the cells resolved and the bundlers that ran, and names no exception because every fixture gives one verdict on every cell`,
        async () => {
          const sentence = measuredSentence(directory, title)
          const resolved = [
            ...new Set(await Promise.all(cells().map((cell) => resolvedVersion(cell)))),
          ].toSorted((a, b) => a.localeCompare(b))
          const byCell = new Map<string, Map<string, string>>()
          for (const cell of cells()) byCell.set(cell.name, await verdictsOn(cell))
          const bundlers = [...new Set(cells().map((cell) => cell.bundler))].toSorted((a, b) =>
            a.localeCompare(b),
          )
          const table = [...byCell].map(
            ([cell, verdicts]) =>
              `${cell}: ${[...verdicts].map(([fixture, verdict]) => `${fixture} ${verdict}`).join('; ')}`,
          )
          console.info(
            `AC-layer-order-guard-35 ${name}: resolved versions ${resolved.join(', ')}; bundlers ${bundlers.join(', ')}; sentence: ${sentence ?? '(none)'}\n${table.join('\n')}`,
          )

          expect(sentence, `${name}: no "measured on" sentence under "${title}"`).toBeDefined()
          const claim = claimOf(sentence!)
          expect(claim.versions, 'the versions the sentence lists').toEqual(resolved)
          expect(claim.bundlers, 'the bundlers the sentence names').toEqual(bundlers)
          const newest = await resolvedVersion(cells(['newest'])[0]!)
          const installed = readFileSync(path.join(NEXT_ROOT!, 'package.json'), 'utf8')
          expect(resolved).toContain(newest)
          expect(resolved).toContain(FLOOR_VERSION)
          expect(newest).toBe((JSON.parse(installed) as { version: string }).version)

          // The sentence names no exception, so every fixture must give one verdict on every cell.
          expect(claim.exceptions, `${name}: the exceptions the sentence names`).toEqual([])
          expect(differing(byCell), 'the fixtures whose verdict differs between cells').toEqual([])
        },
        TIMEOUT,
      )
    }
  },
)

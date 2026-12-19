/* eslint-disable no-console, vitest/no-conditional-expect -- a row records what each cell measured in the test output, and some assertions hold on one bundler only */
/**
 * Core's layer order reader on the stylesheets of real `next build` output, the Next.js half of
 * AC-layer-order-guard-01 and AC-layer-order-guard-20: the route's stylesheets, in the order its
 * HTML links them, are replayed by `replayLayerOrder` and the verdict is compared with Chromium's
 * on the same build. The two scratch readers the criterion names (one that looks for the seven-name
 * statement's text, one that judges each stylesheet alone) are shown to disagree with the browser.
 */
import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Fixture } from '../helpers/layer-order-next-apps.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { routeManifests } from '../../src/layer-order-manifests.ts'
import { HAS_CHROMIUM } from '../helpers/chromium.ts'
import { oracleOf } from '../helpers/layer-order-next-apps-builds.ts'
import {
  chainFiles,
  mBytes,
  mChunk,
  readerVerdict,
  textsOf,
} from '../helpers/layer-order-next-apps-readers.ts'
import { probesOf, SEVEN, STATEMENT, writeFixture } from '../helpers/layer-order-next-apps.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'

const TIMEOUT = 900_000
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')
const suffix = SKIP === undefined ? '' : ` (skipped: ${SKIP})`

const READER_FIXTURES: readonly Fixture[] = [
  'good',
  'bad',
  'jsfirst',
  'tokensfirst',
  'coreonly',
  'pagecss',
  'nested',
]

/**
 * The fixtures each scratch reader must disagree with the browser on, on at least one cell.
 */
const M_BYTES_REDS: readonly Fixture[] = ['good', 'tokensfirst', 'coreonly']
const M_CHUNK_REDS: readonly Fixture[] = ['good', 'jsfirst', 'pagecss', 'tokensfirst', 'coreonly']

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-guard-01: the reader agrees with the browser on real Next.js stylesheets${suffix}`,
  () => {
    for (const cell of cells()) {
      for (const fixture of READER_FIXTURES) {
        it(
          `AC-layer-order-guard-01: ${cell.name}: ${fixture}: the reader's verdict on the route's stylesheets, in link order, equals the browser's`,
          async () => {
            const oracle = await oracleOf(cell, fixture)
            expect(oracle.texts.length, 'the route links at least one stylesheet').toBeGreaterThan(
              0,
            )
            const read = readerVerdict(oracle.texts)
            expect(
              read.verdict,
              `${fixture} on ${cell.name}: the browser computes ${JSON.stringify(oracle.display)}; stylesheets: ${oracle.linked.join(', ')}`,
            ).toBe(oracle.verdict)
            expect(read.count).toBe('all')
            if (oracle.verdict === 'holds') {
              expect(read.registered).toEqual(SEVEN)
            } else {
              expect(read.layer).toBe('overrides')
              expect(new Set(read.registered)).toEqual(new Set(SEVEN))
            }
          },
          TIMEOUT,
        )
      }

      it(
        `AC-layer-order-guard-01: ${cell.name}: control: on Turbopack the output of good holds no seven-name statement at its head, and the byte reader calls it inverted while the browser says holds`,
        async () => {
          const oracle = await oracleOf(cell, 'good')
          expect(oracle.verdict).toBe('holds')
          const hasStatementAtHead = oracle.texts[0]!.css.startsWith(STATEMENT)
          console.info(
            `AC-layer-order-guard-01 ${cell.name}: the head of good's first stylesheet ${hasStatementAtHead ? 'holds' : 'does not hold'} the seven-name statement; the byte reader says ${mBytes(oracle.texts)}`,
          )
          if (cell.bundler === 'turbopack') {
            expect(hasStatementAtHead).toBe(false)
            expect(mBytes(oracle.texts)).toBe('inverted')
          }
        },
        TIMEOUT,
      )
    }

    it(
      'AC-layer-order-guard-01: the byte reader and the per-stylesheet reader are red on the fixtures the criterion names',
      async () => {
        const reds = { bytes: new Set<Fixture>(), chunk: new Set<Fixture>() }
        const rows: string[] = []
        for (const cell of cells()) {
          for (const fixture of READER_FIXTURES) {
            const oracle = await oracleOf(cell, fixture)
            const bytes = mBytes(oracle.texts)
            const chunk = mChunk(oracle.texts)
            if (bytes !== oracle.verdict) reds.bytes.add(fixture)
            if (chunk !== oracle.verdict) reds.chunk.add(fixture)
            rows.push(
              `${cell.name} ${fixture}: browser ${oracle.verdict}, M-bytes ${bytes}, M-chunk ${chunk}`,
            )
          }
        }
        console.info(`AC-layer-order-guard-01 mutants:\n${rows.join('\n')}`)
        console.info(
          `AC-layer-order-guard-01 M-bytes is red on: ${[...reds.bytes].join(', ')}; M-chunk is red on: ${[...reds.chunk].join(', ')}`,
        )
        for (const fixture of M_BYTES_REDS)
          expect(reds.bytes, `M-bytes on ${fixture}`).toContain(fixture)
        for (const fixture of M_CHUNK_REDS)
          expect(reds.chunk, `M-chunk on ${fixture}`).toContain(fixture)
      },
      TIMEOUT,
    )
  },
)

/**
 * The config text of a build with the bundler's own CSS minifier off, or `undefined` when the
 * cell has no such switch.
 */
function unminifiedConfig(cell: Cell): string {
  return cell.bundler === 'turbopack'
    ? 'export default { experimental: { turbopackMinify: false } }\n'
    : 'export default { webpack: (config) => { config.optimization.minimize = false; return config } }\n'
}

/**
 * Builds the fixture with core's PostCSS plugin and `config`, and returns the route's stylesheets
 * in the order the check reads them.
 */
async function builtTexts(
  cell: Cell,
  fixture: Fixture,
  config: string,
): Promise<{ css: string; stylesheet: string }[]> {
  const app = createNextApp(config, { nextRoot: await nextRootOf(cell) })
  try {
    app.write({
      'postcss.config.mjs': "export default { plugins: { '@navecss/core/postcss': {} } }\n",
    })
    writeFixture(app, fixture)
    const run = await app.next(['build', ...cell.flags])
    if (run.code !== 0) throw new Error(`${fixture} on ${cell.name}: build failed:\n${run.output}`)
    const route = routeManifests(app.dir, '.next').find(
      (found) => found.route === probesOf(fixture).route,
    )
    if (route === undefined) throw new Error(`${fixture} on ${cell.name}: no manifest of the route`)
    const files = chainFiles(route)
    const missing = files.filter((file) => !existsSync(path.join(app.dir, '.next', file)))
    if (missing.length > 0) {
      throw new Error(`${fixture} on ${cell.name}: the build does not hold ${missing.join(', ')}`)
    }
    return textsOf(app, files)
  } finally {
    await app.remove()
  }
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-guard-20: the reader gives the same answer on the minified and the unminified bytes${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-guard-20: ${cell.name}: the verdict and the offender agree on each pair, and on Turbopack the byte reader disagrees on at least one`,
        async () => {
          let isByteReaderRed = false
          let isRewritten = false
          const rows: string[] = []
          for (const fixture of READER_FIXTURES) {
            const oracle = await oracleOf(cell, fixture)
            const minified = oracle.texts
            const plain = await builtTexts(cell, fixture, unminifiedConfig(cell))
            const before = readerVerdict(plain)
            const after = readerVerdict(minified)
            const isDiffers =
              plain.map((text) => text.css).join('\n') !==
              minified.map((text) => text.css).join('\n')
            isRewritten ||= isDiffers
            const bytes = [mBytes(plain), mBytes(minified)]
            if (bytes[0] !== bytes[1]) isByteReaderRed = true
            rows.push(
              `${fixture}: bytes differ ${isDiffers}; reader ${before.verdict}/${before.layer ?? '-'} then ${after.verdict}/${after.layer ?? '-'}; M-bytes ${bytes.join(' then ')}`,
            )
            expect(after.verdict, `${fixture} on ${cell.name}`).toBe(before.verdict)
            expect(after.layer, `${fixture} on ${cell.name}`).toBe(before.layer)
          }
          console.info(`AC-layer-order-guard-20 ${cell.name}:\n${rows.join('\n')}`)
          if (cell.bundler === 'turbopack') {
            // The pair is real only if switching the minifier off changed the bytes.
            expect(isRewritten, 'turbopackMinify: false changes the built CSS').toBe(true)
            expect(isByteReaderRed, 'M-bytes disagrees on at least one pair').toBe(true)
          } else {
            console.info(
              `AC-layer-order-guard-20 ${cell.name}: optimization.minimize = false ${isRewritten ? 'changed' : 'did not change'} the built CSS; M-bytes ${isByteReaderRed ? 'disagrees' : 'does not disagree'} on a pair`,
            )
          }
        },
        TIMEOUT,
      )
    }
  },
)

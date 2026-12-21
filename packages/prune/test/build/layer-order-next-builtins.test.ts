/* eslint-disable no-console, vitest/no-conditional-expect -- a row records what a bundler's output holds where the spec did not measure it, and some assertions hold on one bundler only */
/**
 * The real halves of AC-layer-order-guard-34 and AC-layer-order-guard-47: a route whose manifest
 * lists no stylesheet passes silently, built-in routes are never named, and an entry of another
 * kind (a boundary) warns only when it lists a stylesheet. The doctored copies are the real
 * build's own manifests, edited.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'

import { routeManifests } from '../../src/layer-order-manifests.ts'
import { checkLayerOrder } from '../../src/layer-order.ts'
import { readManifestFile, writeManifestFile } from '../helpers/layer-order-next-apps-readers.ts'
import { checkLines, hasCheckOutput } from '../helpers/layer-order-next-apps.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'

const TIMEOUT = 900_000
const suffix = SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`

const PAGE = 'export default function Page() {\n  return <main />\n}\n'
const BUILT_IN = /\/_(?:not-found|global-error)/u

/**
 * A single root layout app (the default layout imports `globals.css`) with `/` and `/about`.
 */
function singleRootApp(nextRoot: string): NextApp {
  const app = createNextApp(undefined, { nextRoot })
  app.write({ 'app/about/page.jsx': PAGE })
  return app
}

/**
 * The route's page manifest file of a build.
 */
function manifestFile(app: NextApp, route: string): string {
  return path.join(app.dir, '.next/server/app', route, 'page_client-reference-manifest.js')
}

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-guard-34: a route whose manifest lists no stylesheet passes silently${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-guard-34: ${cell.name}: a single root layout app builds green and names no built-in route`,
        async () => {
          const app = singleRootApp(await nextRootOf(cell))
          try {
            const run = await app.next(['build', ...cell.flags])
            expect(run.code, run.output).toBe(0)
            expect(hasCheckOutput(run.output), run.output).toBe(false)
            for (const line of checkLines(run.output)) expect(line).not.toMatch(BUILT_IN)

            const manifests = routeManifests(app.dir, '.next')
            const routes = manifests.map((route) => route.route)
            expect(routes).toContain('/')
            expect(routes).toContain('/about')
            const globalError = manifests.find((route) => route.route === '/_global-error')
            const listed = globalError?.chain.flatMap((entry) => entry.files) ?? []
            if (cell.bundler === 'turbopack') {
              // The guard that the fixture reaches the case.
              expect(globalError, 'the manifest of /_global-error').toBeDefined()
              expect(listed).toEqual([])
            } else {
              // Not measured by the spec: recorded.
              console.info(
                `AC-layer-order-guard-34 ${cell.name}: /_global-error ${globalError === undefined ? 'has no manifest' : `lists ${listed.length} stylesheet(s): ${listed.join(', ')}`}`,
              )
            }
            // The built-in route that does carry the root layout's CSS is read like any route.
            expect(checkLayerOrder(app.dir, '.next')).toEqual({ stops: [], warnings: [] })
          } finally {
            await app.remove()
          }
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-guard-34: ${cell.name}: a user route with an empty list passes silently, and an inverted list under a built-in key is not read (control: under the layout's key it fails)`,
        async () => {
          const app = singleRootApp(await nextRootOf(cell))
          try {
            const run = await app.next(['build', ...cell.flags])
            expect(run.code, run.output).toBe(0)

            const source = readManifestFile(manifestFile(app, 'about'))['/about/page']!
            const keys = Object.keys(source.entryCSSFiles ?? {})
            const layoutKey = keys.find((key) => key.endsWith('app/layout'))
            expect(layoutKey, `a key for the root layout among ${keys.join(', ')}`).toBeDefined()
            const realFiles = source.entryCSSFiles![layoutKey!] as unknown[]

            // An inverted list: a stylesheet that registers `overrides` first.
            const inverted = 'static/chunks/inverted-order.css'
            const invertedFile = path.join(app.dir, '.next', inverted)
            mkdirSync(path.dirname(invertedFile), { recursive: true })
            writeFileSync(invertedFile, '@layer overrides { .x { display: block } }\n')

            const doctor = (route: string, lists: Record<string, unknown[]>): void => {
              writeManifestFile(manifestFile(app, route), {
                [`/${route}/page`]: { ...source, entryCSSFiles: lists },
              })
            }
            doctor('empty', {})
            doctor('empty-list', { [layoutKey!]: [] })
            doctor('builtin-key', {
              [layoutKey!]: realFiles,
              [`${app.dir}/node_modules/next/dist/client/components/builtin/global-error.js`]: [
                inverted,
              ],
              '[project]/node_modules/next/dist/client/components/builtin/global-error.js': [
                inverted,
              ],
            })
            doctor('control', { [layoutKey!]: [inverted, ...realFiles] })

            const check = checkLayerOrder(app.dir, '.next')
            const isNamed = (text: string, route: string): boolean =>
              new RegExp(`route ${route} `, 'u').test(text)
            // Only the control route fails; the others print nothing at all.
            expect(check.stops).toHaveLength(1)
            expect(isNamed(check.stops[0]!, '/control')).toBe(true)
            expect(
              check.warnings.filter((text) => /\/(?:empty|empty-list|builtin-key)\b/u.test(text)),
            ).toEqual([])
            expect(`${check.stops.join('')}${check.warnings.join('')}`).not.toMatch(BUILT_IN)
          } finally {
            await app.remove()
          }
        },
        TIMEOUT,
      )
    }
  },
)

const BOUNDARIES = ['loading', 'error', 'not-found'] as const

/**
 * The files of `/shop`: a page and its three boundaries, with a CSS Module each or none.
 */
function shopFiles(hasModules: boolean): Record<string, string> {
  const files: Record<string, string> = { 'app/shop/page.jsx': PAGE }
  for (const boundary of BOUNDARIES) {
    const isError = boundary === 'error'
    const style = hasModules ? `import styles from './${boundary}.module.css'\n` : ''
    const className = hasModules ? ' className={styles.root}' : ''
    const parameters = isError ? '{ reset }' : ''
    files[`app/shop/${boundary}.jsx`] =
      `${isError ? "'use client'\n\n" : ''}${style}export default function Boundary(${parameters}) {\n  return <p${className}>${boundary}</p>\n}\n`
    if (hasModules) files[`app/shop/${boundary}.module.css`] = '.root {\n  color: red;\n}\n'
  }
  return files
}

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-guard-47: an entry of another kind warns only when it lists a stylesheet${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-guard-47: ${cell.name}: boundaries with no CSS pass silently, and with a CSS Module each warn once for that reason and never fail`,
        async () => {
          const plain = createNextApp(undefined, { nextRoot: await nextRootOf(cell) })
          try {
            plain.write(shopFiles(false))
            const run = await plain.next(['build', ...cell.flags])
            expect(run.code, run.output).toBe(0)
            expect(hasCheckOutput(run.output), run.output).toBe(false)
            expect(checkLayerOrder(plain.dir, '.next')).toEqual({ stops: [], warnings: [] })
          } finally {
            await plain.remove()
          }

          const modules = createNextApp(undefined, { nextRoot: await nextRootOf(cell) })
          try {
            modules.write(shopFiles(true))
            const run = await modules.next(['build', ...cell.flags])
            expect(run.code, run.output).toBe(0)
            const lines = checkLines(run.output)
            // One warning, for the one reason, naming the route and its entries.
            expect(lines, run.output).toHaveLength(1)
            expect(lines[0]).toContain(
              'the layer order was not checked on 1 App Router route: /shop (',
            )
            const listed = BOUNDARIES.filter((boundary) =>
              lines[0]!.includes(`app/shop/${boundary}`),
            )
            console.info(
              `AC-layer-order-guard-47 ${cell.name}: the warning lists ${listed.length} of ${BOUNDARIES.length} boundaries: ${listed.join(', ')}`,
            )
            expect(listed).toEqual([...BOUNDARIES])
            for (const line of lines) expect(line).not.toMatch(BUILT_IN)

            // Doctored: every entry of another kind lists nothing, whatever its kind.
            const file = manifestFile(modules, 'shop')
            expect(existsSync(file)).toBe(true)
            const source = readManifestFile(file)['/shop/page']!
            const lists = Object.fromEntries(
              Object.entries(source.entryCSSFiles ?? {}).map(([key, list]) => [
                key,
                BOUNDARIES.some((boundary) => key.includes(`/shop/${boundary}`)) ? [] : list,
              ]),
            )
            writeManifestFile(file, { '/shop/page': { ...source, entryCSSFiles: lists } })
            expect(readFileSync(file, 'utf8')).toContain('entryCSSFiles')
            expect(checkLayerOrder(modules.dir, '.next')).toEqual({ stops: [], warnings: [] })
          } finally {
            await modules.remove()
          }
        },
        TIMEOUT,
      )
    }
  },
)

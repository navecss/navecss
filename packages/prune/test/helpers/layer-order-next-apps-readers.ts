/**
 * What the layer order rows read of a build's stylesheets and manifests: the route's chain of
 * stylesheets, the reader's verdict on them, two scratch readers that match bytes or judge one
 * stylesheet alone (the spec's M-bytes and M-chunk), and the doctoring of a build's manifests. Not a
 * test file and registers no tests.
 */
import { replayLayerOrder } from '@navecss/core/collect'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import type { RouteManifest } from '../../src/layer-order-manifests.ts'
import type { Verdict } from './layer-order-probes.ts'
import type { NextApp } from './next-app.ts'

import { readManifests } from '../../src/layer-order-manifest-data.ts'
import { STATEMENT } from './layer-order-next-apps.ts'

/**
 * The route's stylesheets as the check reads them: the files of its chain, each once, in order.
 */
export function chainFiles(route: RouteManifest): string[] {
  return [...new Set(route.chain.flatMap((entry) => entry.files))]
}

/**
 * The route's stylesheets, in the given order, as the texts the reader takes.
 */
export function textsOf(
  app: NextApp,
  files: readonly string[],
): { css: string; stylesheet: string }[] {
  return files.map((file) => ({
    stylesheet: file,
    css: readFileSync(path.join(app.dir, '.next', file), 'utf8'),
  }))
}

/**
 * What the reader says of an ordered list of texts, as a verdict, with the registered names.
 */
export function readerVerdict(texts: readonly { css: string; stylesheet: string }[]): {
  count: string
  layer: string | undefined
  registered: readonly string[]
  verdict: Verdict | 'cannot-tell'
} {
  const result = replayLayerOrder([...texts])
  return {
    verdict: result.outcome,
    count: result.count,
    registered: result.registered,
    layer: result.outcome === 'inverted' ? result.layer : undefined,
  }
}

/**
 * The scratch reader that looks for the seven-name statement's text (the spec's M-bytes): the page
 * holds when the statement appears, letter for letter as written in `@navecss/core/layers`,
 * before any other `@layer`. A minifier that rewrites the statement's spacing hides it.
 */
export function mBytes(texts: readonly { css: string }[]): Verdict {
  const css = texts.map((text) => text.css).join('\n')
  const at = css.indexOf(STATEMENT)
  return at !== -1 && at <= css.indexOf('@layer') ? 'holds' : 'inverted'
}

/**
 * The scratch reader that judges each stylesheet alone (the spec's M-chunk): inverted when one
 * declares a layer without the seven-name statement, as written, first.
 */
export function mChunk(texts: readonly { css: string }[]): Verdict {
  const isDeclaringWithoutStatement = texts.some(({ css }) => {
    const first = css.indexOf('@layer')
    return first !== -1 && css.indexOf(STATEMENT) !== first
  })
  return isDeclaringWithoutStatement ? 'inverted' : 'holds'
}

/**
 * What the check reads of a manifest file: each page's `entryCSSFiles`, read as data as the check
 * reads it.
 */
export function readManifestFile(
  file: string,
): Record<string, { entryCSSFiles?: Record<string, unknown> }> {
  const manifests = readManifests(readFileSync(file, 'utf8'))
  if (manifests === undefined) throw new Error(`the check cannot read ${file} as data`)
  return manifests as Record<string, { entryCSSFiles?: Record<string, unknown> }>
}

/**
 * Writes a manifest file that sets `manifests`, the shape webpack's own file has: the registry
 * made sure of, then one assignment per page.
 */
export function writeManifestFile(file: string, manifests: Record<string, unknown>): void {
  mkdirSync(path.dirname(file), { recursive: true })
  const sets = Object.entries(manifests).map(
    ([page, manifest]) =>
      `globalThis.__RSC_MANIFEST[${JSON.stringify(page)}]=${JSON.stringify(manifest)};`,
  )
  writeFileSync(
    file,
    ['globalThis.__RSC_MANIFEST=(globalThis.__RSC_MANIFEST||{});', ...sets].join(''),
  )
}

/**
 * Every route manifest file of a build.
 */
export function manifestPaths(app: NextApp): string[] {
  const root = path.join(app.dir, '.next/server/app')
  if (!existsSync(root)) return []
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('_client-reference-manifest.js'))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .toSorted((a, b) => a.localeCompare(b))
}

/**
 * Makes every route of the build read as having no entries: the key `entryCSSFiles` is renamed in
 * each manifest, as a release that moved the lists would.
 */
export function doctorManifests(app: NextApp): void {
  for (const file of manifestPaths(app)) {
    writeFileSync(
      file,
      readFileSync(file, 'utf8').replaceAll('"entryCSSFiles"', '"entryCssFilesMoved"'),
    )
  }
}

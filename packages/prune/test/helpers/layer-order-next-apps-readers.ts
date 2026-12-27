/**
 * What the layer order rows read of a build's stylesheets and manifests: the route's chain of
 * stylesheets, the reader's verdict on them, two scratch readers that match bytes or judge one
 * stylesheet alone (the spec's M-bytes and M-chunk), and the doctoring of a build's manifests. Not a
 * test file and registers no tests.
 */
import { replayLayerOrder } from '@navecss/core/collect'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import type { RouteManifest } from '../../src/layer-order-manifests.ts'
import type { Verdict } from './layer-order-probes.ts'
import type { NextApp } from './next-app.ts'

import { readManifestFile, writeManifestFile } from './layer-order-manifest-files.ts'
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
 * An entry's key in the other bundler's shape, naming nothing of the project.
 */
function otherBundlerKey(key: string): string {
  if (key.startsWith('[project]/')) return key.replace('[project]', '/not/the/project')
  return `[project]/renamed/${key.split(path.sep).filter(Boolean).join('/')}`
}

/**
 * Gives every entry of the build's manifests a key in the other bundler's shape, which names nothing
 * of the project, as a release that changed the keys would.
 */
export function doctorManifests(app: NextApp): void {
  for (const file of manifestPaths(app)) {
    const doctored = Object.entries(readManifestFile(file)).map(([page, manifest]) => {
      const lists = Object.entries(manifest.entryCSSFiles ?? {})
      const entryCSSFiles = Object.fromEntries(
        lists.map(([key, list]) => [otherBundlerKey(key), list]),
      )
      return [page, { ...manifest, entryCSSFiles }]
    })
    writeManifestFile(file, Object.fromEntries(doctored) as Record<string, unknown>)
  }
}

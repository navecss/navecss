/**
 * Reads and writes a manifest file of a build as data. Not a test file and registers no tests.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { readManifests } from '../../src/layer-order-manifest-data.ts'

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

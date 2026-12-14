/**
 * What the Astro fixture's bundle probe recorded: the bundle of each of the project's Vite builds,
 * by environment, as the layer order check read it. Not a test file.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import type { AstroApp } from './astro-app.ts'

/**
 * The bundle of one of the project's Vite builds: each file's text by its file name.
 */
export interface ProbedBundle {
  readonly environment: string
  readonly files: Readonly<Record<string, string>>
}

/**
 * The bundle of each of `app`'s Vite builds, as the probe recorded it.
 */
export function probeBundles(app: AstroApp): ProbedBundle[] {
  return JSON.parse(
    readFileSync(path.join(app.root, 'probe-bundles.json'), 'utf8'),
  ) as ProbedBundle[]
}

/**
 * The CSS a build writes, for tests of the check that reads it: files under `<distDir>/static`,
 * as Next.js writes them.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import type { Project } from './project.ts'

import { writeManifestFile } from './layer-order-manifest-files.ts'

/**
 * Writes `css` as a file of the build output (`static/css/app.css` unless `file` says otherwise,
 * relative to `distDir`) and returns its absolute path.
 */
export function writeBuildCss(
  project: Project,
  css: string,
  options: { readonly distDir?: string; readonly file?: string } = {},
): string {
  const { distDir = '.next', file = 'static/css/app.css' } = options
  const target = path.join(project.dir, distDir, file)
  mkdirSync(path.dirname(target), { recursive: true })
  writeFileSync(target, css)
  return target
}

/**
 * Writes `css` as `writeBuildCss` does, and what a build of a project with an App Router page writes
 * beside it: the page's manifest, whose root layout lists a stylesheet with Nave's order statement
 * first. The layer order check reads that page whole and prints nothing, so a test of another part
 * of the build check sees only what that part prints.
 */
export function writeBuildOutput(
  project: Project,
  css: string,
  options: { readonly distDir?: string } = {},
): void {
  const { distDir = '.next' } = options
  const layers = 'static/css/layers.css'
  const statement =
    '@layer tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, overrides;\n'
  writeBuildCss(project, css, options)
  writeBuildCss(project, statement, { distDir, file: layers })
  const file = 'server/app/page_client-reference-manifest.js'
  writeManifestFile(path.join(project.dir, distDir, file), {
    '/page': {
      entryCSSFiles: { [path.join(project.dir, 'app/layout')]: [{ inlined: false, path: layers }] },
    },
  })
}

/**
 * What Next.js hands the hook for the project: its directory and its absolute build directory.
 */
export function hookMetadata(
  project: Project,
  distDir = '.next',
): {
  readonly distDir: string
  readonly projectDir: string
} {
  return { projectDir: project.dir, distDir: path.join(project.dir, distDir) }
}

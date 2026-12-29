/**
 * Whether a project's App Router has a page, read from its source rather than from the build:
 * Next.js can move or rename the files the build writes, never the files a project writes.
 */
import path from 'node:path'

import { findEntries } from './entries.ts'
import { appDirectoryOf } from './layer-order-manifest-lists.ts'

/**
 * The extensions Next.js reads a page with when the config sets no `pageExtensions`.
 */
export const DEFAULT_PAGE_EXTENSIONS = ['tsx', 'ts', 'jsx', 'js']

/**
 * Whether the project's App Router directory (`app`, or `src/app` when there is no `app`) holds a
 * file named `page` with one of the page extensions, at any depth, outside a private folder (one
 * whose name starts with `_`, from which Next.js routes nothing).
 * @param dir The project directory.
 * @param pageExtensions The config's `pageExtensions`, absent when it sets none.
 */
export function hasAppRouterPage(dir: string, pageExtensions?: readonly string[]): boolean {
  const names = new Set(
    (pageExtensions ?? DEFAULT_PAGE_EXTENSIONS).map((extension) => `page.${extension}`),
  )
  const app = path.join(dir, appDirectoryOf(dir), path.sep)
  return findEntries(dir, pageExtensions).files.some(
    (file) => file.startsWith(app) && names.has(path.basename(file)),
  )
}

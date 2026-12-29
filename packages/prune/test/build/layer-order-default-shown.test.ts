/**
 * What the rule for the entries of a shared file says of one app of real files, against what
 * `next build` on Turbopack lists for each page, on both Next.js versions. Next.js does not
 * document which entries it shows with a page, so a release that picks differently fails here: on a
 * pair that differs and is not in the list, and on a pair in the list that no longer differs.
 */
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'

import { shownWith } from '../../src/layer-order-shown.ts'
import { readManifestFile } from '../helpers/layer-order-manifest-files.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { noteNextCrash, RETRY_ON_NEXT_CRASH } from '../helpers/next-crash.ts'
import { canBeBeside, ENTRIES, treeFiles } from '../helpers/shown-trees.ts'

const TIMEOUT = 900_000
const suffix = SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`

/**
 * The pairs that differ on both versions, all in layouts with a slot inside a slot that shows only
 * a `default`, or nothing. `made up` is an entry the rule shows and the page does not list, and
 * `missed` the reverse.
 */
const BOTH: readonly string[] = [
  'made up /s23/photo/page app/s23/@m/default',
  'made up /s25/z/page app/s25/@m/@in/default',
  'made up /s27/photo/x/page app/s27/@m/photo/@in/default',
  'missed /s23/photo/page app/s23/@m/layout',
  'missed /s23/photo/page app/s23/@m/photo/@in/page',
  'missed /s23/photo/page app/s23/@m/photo/layout',
  'missed /s25/photo/page app/s25/@m/layout',
  'missed /s25/photo/page app/s25/@m/template',
  'missed /s25/z/page app/s25/@m/@in/layout',
  'missed /s25/z/page app/s25/@m/@in/z/page',
  'missed /s25/z/page app/s25/@m/layout',
  'missed /s25/z/page app/s25/@m/template',
  'missed /s27/photo/page app/s27/@m/photo/layout',
  'missed /s27/photo/x/page app/s27/@m/photo/@in/x/page',
  'missed /s27/photo/x/page app/s27/@m/photo/layout',
]

/**
 * The pairs that differ on Next.js 16.2.0 alone, where a page that intercepts a route also shows
 * the `default`s beside it.
 */
const AT_FLOOR: readonly string[] = [
  'made up /s34/@m/(.)photo/@in/page app/s34/@m/(.)photo/@in/page',
  'made up /s34/@m/(.)photo/page app/s34/@m/(.)photo/@in/page',
  'missed /s1/@m/(.)photo/page app/s1/default',
  'missed /s13/@a/(.)photo/page app/s13/@b/default',
  'missed /s13/@a/(.)photo/page app/s13/default',
  'missed /s26/feed/@m/(..)photo/page app/s26/feed/default',
  'missed /s34/@m/(.)photo/@in/page app/s34/@m/(.)photo/@in/default',
  'missed /s34/@m/(.)photo/@in/page app/s34/default',
  'missed /s34/@m/(.)photo/page app/s34/@m/(.)photo/@in/default',
  'missed /s34/@m/(.)photo/page app/s34/default',
  'missed /s34/@m/(.)photo/x/page app/s34/default',
  'missed /s35/feed/@m/(..)photo/page app/s35/feed/@k/default',
  'missed /s35/feed/@m/(..)photo/page app/s35/feed/default',
  'missed /s36/feed/(..)photo/page app/s36/@n/default',
]

const inOrder = (values: readonly string[]): string[] =>
  values.toSorted((a, b) => a.localeCompare(b))

/**
 * The entries each page's manifest lists with a stylesheet, by the page's entry.
 */
function listedByPage(app: NextApp): Map<string, Set<string>> {
  const server = path.join(app.dir, '.next/server/app')
  const files = readdirSync(server, { recursive: true, encoding: 'utf8' }).filter(
    (file) => path.basename(file) === 'page_client-reference-manifest.js',
  )
  const manifests = files.flatMap((file) =>
    Object.entries(readManifestFile(path.join(server, file))),
  )
  return new Map(
    manifests
      .filter(([key]) => !key.startsWith('/_'))
      .map(([key, manifest]) => [`app${key}`, listedIn(manifest.entryCSSFiles ?? {})]),
  )
}

/**
 * The entries of one manifest that list a stylesheet, project-relative.
 */
function listedIn(lists: Record<string, unknown>): Set<string> {
  const listed = Object.entries(lists).filter(([, files]) => (files as unknown[]).length > 0)
  return new Set(listed.map(([entry]) => `app${entry.slice(entry.indexOf('apps/web/app') + 12)}`))
}

/**
 * The pairs of a page and an entry that can be beside it where the rule and the manifest differ,
 * and how many pairs there were.
 */
function compared(pages: ReadonlyMap<string, ReadonlySet<string>>): {
  readonly differing: string[]
  readonly pairs: number
} {
  const entries = ENTRIES.toSorted((a, b) => a.split('/').length - b.split('/').length)
  const NEVER = 'zz/none'
  const pairs = [...pages].flatMap(([page, listed]) =>
    entries
      .filter((entry) => canBeBeside(entry, page))
      .map((entry) => ({ entry, listed: listed.has(entry), page })),
  )
  const differing = pairs.flatMap(({ entry, listed, page }) => {
    // A second entry that is never shown keeps "nothing found" from counting the one asked about.
    const isShown = !shownWith([entry, NEVER], page, entries).includes(NEVER)
    if (isShown === listed) return []
    return [`${isShown ? 'made up' : 'missed'} ${page.slice('app'.length)} ${entry}`]
  })
  return { differing: inOrder(differing), pairs: pairs.length }
}

describe.skipIf(SKIP_REASON !== undefined)(`the entries Next.js shows with a page${suffix}`, () => {
  describe.each(
    cells()
      .filter((cell) => cell.bundler === 'turbopack')
      .map((cell) => [cell.name, cell] as const),
  )('%s', { retry: RETRY_ON_NEXT_CRASH }, (_name, cell) => {
    it(
      'AC-layer-order-default-37: each page lists what the rule says, but for the pairs in the list',
      async () => {
        const app = createNextApp('export default {}\n', { nextRoot: await nextRootOf(cell) })
        try {
          app.delete('app')
          app.delete('jsconfig.json')
          app.write({ ...treeFiles(), 'postcss.config.mjs': 'export default { plugins: {} }\n' })
          const run = await app.next(['build', ...cell.flags])
          noteNextCrash(run.output)

          expect(run.code, run.output).toBe(0)
          const { differing, pairs } = compared(listedByPage(app))
          expect(pairs).toBe(1340)
          expect(differing).toEqual(
            inOrder(cell.version === 'floor' ? [...BOTH, ...AT_FLOOR] : BOTH),
          )
        } finally {
          await app.remove()
        }
      },
      TIMEOUT,
    )
  })
})

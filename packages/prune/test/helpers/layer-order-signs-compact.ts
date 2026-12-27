/**
 * The manifest Turbopack writes from Next.js 16.5.1, with its stylesheet lists rewritten into shapes
 * the check does not read. Not a test file and registers no tests.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import type { SignRows } from './layer-order-signs.ts'

import { goodRoute, nextBuild, writeBuildFile } from './layer-order-next.ts'
import { unreadOf } from './layer-order-signs-rows.ts'
import { MANIFEST } from './layer-order-strict-synth-builds.ts'
import { GOOD_FIRST_TEXT } from './layer-order-strict-synth.ts'

const FROZEN_FILE = path.join(
  import.meta.dirname,
  '../fixtures/shared-runs/page_client-reference-manifest.js.txt',
)
const FROZEN_ROUTE = '[locale]/shop/[id]'
const FROZEN_SHEETS = [
  'static/chunks/3-677620qnrau.css',
  'static/chunks/1-q4dqwi-q9bu.css',
  'static/chunks/1bvra1bb5ozi2.css',
]
const PAGE_LIST = '"[project]/app/[locale]/shop/[id]/page":[{"path":s[10],"inlined":false},'

/**
 * The manifest file Turbopack writes from Next.js 16.5.1, beside a route read whole, with its lists
 * rewritten by hand in that file's own form.
 */
export function compactRows(): SignRows {
  const text = readFileSync(FROZEN_FILE, 'utf8')
  const lists = text.slice(text.indexOf('"entryCSSFiles":'), text.indexOf(',"entryJSFiles":'))
  const pageList = lists.slice(lists.indexOf(PAGE_LIST), -1)
  const changes: readonly (readonly [string, string, string])[] = [
    ['unchanged', lists, lists],
    ['null', lists, '"entryCSSFiles":null'],
    ['a string', lists, '"entryCSSFiles":s[10]'],
    ['a number', lists, '"entryCSSFiles":7'],
    ['a string beside lists', pageList, '"[project]/app/[locale]/shop/[id]/page":s[10]'],
    [
      'an object beside lists',
      pageList,
      '"[project]/app/[locale]/shop/[id]/page":{"path":s[10],"inlined":false}',
    ],
    ['null beside lists', pageList, '"[project]/app/[locale]/shop/[id]/page":null'],
  ]
  return changes.map(([what, find, replacement]) => ({
    name: `compact, ${what}`,
    says: what === 'unchanged' ? [] : [unreadOf(FROZEN_ROUTE)],
    make: async (shape) => {
      const project = await nextBuild({ shape, routes: [goodRoute()] })
      if (text.split(find).length !== 2)
        throw new Error(`the manifest holds ${find} other than once`)
      const changed = text.replace(find, () => replacement)
      writeBuildFile(project, `server/app/${FROZEN_ROUTE}/${MANIFEST}`, changed)
      for (const file of FROZEN_SHEETS) writeBuildFile(project, file, GOOD_FIRST_TEXT)
      return project
    },
  }))
}

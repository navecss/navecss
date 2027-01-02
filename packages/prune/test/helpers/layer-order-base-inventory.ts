/**
 * Finds every layer order fixture of these tests by name, so one that is in neither list of
 * `layer-order-base-builds.ts`, `layer-order-base-apps.ts` and `layer-order-base-described.ts` is
 * seen, and none can be added without saying what its output is compared with. Not a test file and
 * registers no tests.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import type { RouteSpec } from './layer-order-next.ts'

import { everyPlacedFixture } from './layer-order-placed-rows-named.ts'
import { rows } from './layer-order-strict-synth.ts'

const TEST_ROOT = path.resolve(import.meta.dirname, '..')
const MAKES_A_BUILD =
  /\b(?:nextBuild|builtOf|emptiedBuild|withoutRecord|handlerApp|projectOf|buildFixture|buildRow|createNextApp|createUnorderedApp|guardedBuild|withGuarded|mixedApp|mixedBuild)\(/gu

/**
 * What a helper that makes files or doctors a build is called: `write…`, `…Files`, `…App`,
 * `…Build` and the verbs of the doctorings.
 */
const MAKER_NAME =
  /^(?:write|refuse|lock|rename|delete|plant|doctor|withEntry|withoutRecord)|(?:Files|App|Build)$/u

/**
 * The helpers of that name that make no fixture of their own: they write or build what they are
 * given, or their fixtures are named above by app.
 */
const PLUMBING = new Set([
  'chainFiles',
  'entryCssFiles',
  'externalFiles',
  'fixtureFiles',
  'guardedBuild',
  'nestedFiles',
  'nextBuild',
  'pagesFiles',
  'recordOfApp',
  'recordOfBuild',
  'writeApp',
  'writeBuildFile',
  'writeBuilt',
  'writeFixture',
  'writeManifest',
  'writeManifestFile',
])

const read = (file: string): string => readFileSync(path.join(TEST_ROOT, file), 'utf8')

/**
 * The members of the string union `name` that `file` exports.
 */
function unionOf(file: string, name: string): string[] {
  const [, members = ''] =
    new RegExp(String.raw`export type ${name} =([^\n]*(?:\n +[^\n]+)*)`, 'u').exec(read(file)) ?? []
  return Array.from(members.matchAll(/'([^']+)'/gu), ([, member]) => member!)
}

/**
 * Whether the route is a slot's page, which is judged with the page it is shown beside, or an entry
 * of the route that is neither a layout nor its page lists a stylesheet.
 */
export function hasOtherSheet({ dir, entries }: RouteSpec): boolean {
  if (dir.split('/').some((segment) => segment.startsWith('@'))) return true
  return Object.entries(entries).some(
    ([entry, files]) =>
      files.length > 0 &&
      (entry.includes('@') ||
        (!/(?:^|\/)layout$/u.test(entry) && entry !== (dir === '' ? 'page' : `${dir}/page`))),
  )
}

/**
 * Every layer order fixture of the test tree, by name. The rows of the whole-reading table and of a
 * stylesheet outside the layouts and page are left out when a route of theirs has such a
 * stylesheet, which is what `judged` describes.
 */
export function inventory(): string[] {
  const helpers = readdirSync(path.join(TEST_ROOT, 'helpers')).filter((file) =>
    file.startsWith('layer-order-'),
  )
  const made = helpers.flatMap((file) =>
    Array.from(
      read(`helpers/${file}`).matchAll(/^export (?:async )?function (\w+)/gmu),
      ([, name]) => name!,
    ),
  )
  const files = readdirSync(TEST_ROOT, { encoding: 'utf8', recursive: true })
    .filter((file) => file.endsWith('.test.ts') && read(file).includes('AC-layer-order-'))
    // The tests of the order statement the plugin writes build apps of their own, for the plugin
    // and not for the check.
    .filter((file) => !path.basename(file).startsWith('layer-order-statement'))
    .toSorted((a, b) => a.localeCompare(b))
  // The builds where the check reads nothing from a page are made in these tables, not in a test.
  const tables = helpers
    .filter((file) => file.startsWith('layer-order-signs-'))
    .map((file) => `helpers/${file}`)
  const tabled = [
    ...rows().map((row) => ({ name: `row ${row.id}`, routes: row.routes })),
    ...everyPlacedFixture(),
  ]
  return [
    ...unionOf('helpers/layer-order-next-apps.ts', 'Fixture').map((name) => `app ${name}`),
    ...unionOf('helpers/layer-order-next-apps-external.ts', 'ExternalFixture').map(
      (name) => `external ${name}`,
    ),
    ...made
      .filter((name) => MAKER_NAME.test(name) && !PLUMBING.has(name))
      .map((name) => `helper ${name}`),
    ...[...files, ...tables].flatMap((file) => {
      const count = read(file).match(MAKES_A_BUILD)?.length ?? 0
      return count === 0 ? [] : [`${file}: ${count} ${count === 1 ? 'build' : 'builds'}`]
    }),
    ...tabled
      .filter(({ routes }) => routes.every((route) => !hasOtherSheet(route)))
      .map(({ name }) => name),
  ]
}

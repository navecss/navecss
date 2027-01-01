/**
 * AC-layer-order-default-51: only a record that says the App Router loads none of Nave's CSS
 * silences anything, and it silences one message only. Each build is checked twice, with the record
 * saying so and with the field taken out, under both values of `uncheckedLayerOrder`.
 */
import { isDeepStrictEqual } from 'node:util'
import { afterAll, describe, expect, it } from 'vitest'

import type { UncheckedLayerOrder } from '../src/layer-order.ts'
import type { KeyShape } from './helpers/layer-order-next.ts'
import type { Build } from './helpers/layer-order-pages-only-builds.ts'
import type { Recorded } from './helpers/layer-order-record.ts'
import type { Project } from './helpers/project.ts'

import { checkBuild } from '../src/hook.ts'
import { NEXT_INLINE_CSS_STOP, nextUnreadableVersionStop } from '../src/layer-order-stops.ts'
import { nextUnreadableVersion } from '../src/layer-order-texts.ts'
import { nextVersion } from '../src/next-version.ts'
import { NO_RECORD } from '../src/texts.ts'
import { hookMetadata } from './helpers/build-output.ts'
import { OPTIONS, SHAPES } from './helpers/layer-order-next.ts'
import {
  BUILD_GROUPS,
  hasRecord,
  PLACED_GROUP,
  setSays,
} from './helpers/layer-order-pages-only-builds.ts'
import { bothOf, mixedBuild, PRINTS, SILENT_UNDER_BOTH } from './helpers/layer-order-pages-only.ts'
import { LAYER_ORDER, registerParity } from './helpers/layer-order-parity.ts'
import { saidIn } from './helpers/layer-order-reasons.ts'
import { recording } from './helpers/layer-order-record.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'
import { loadStrictVariant, removeStrictVariants } from './layer-order-strict-synth-variant.ts'

registerIsolation()
registerParity()

afterAll(removeStrictVariants)

const VALUES: readonly UncheckedLayerOrder[] = ['warn', 'error']

/**
 * What the check prints for the build under a value, when the record says so and when it has no
 * such field.
 */
async function bothRecords(
  project: Project,
  { config, distDir, options = OPTIONS }: Build,
  value: UncheckedLayerOrder,
  check: typeof checkBuild,
): Promise<{ readonly absent: Recorded; readonly yes: Recorded }> {
  const run = (): Promise<Recorded> =>
    recording(() =>
      check(hookMetadata(project, distDir), options, {
        ...config,
        uncheckedLayerOrder: value,
      }),
    )
  setSays(project, true, distDir)
  const yes = await run()
  setSays(project, undefined, distDir)
  return { absent: await run(), yes }
}

/**
 * The reason a text gives, or the text's own kind when it is no reason of the two values.
 */
function kindOf(
  text: string,
  value: UncheckedLayerOrder,
  project: Project,
  dist = '.next',
): string {
  if (text === NEXT_INLINE_CSS_STOP) return 'inline css'
  if (text.startsWith('withNave(): the layers on route ')) return 'inversion'
  if (!LAYER_ORDER.test(text)) return 'not of this check'
  const slots = { dist, version: nextVersion(project.dir) }
  return saidIn(text, value, slots).split(':', 1)[0]!
}

/**
 * Every build of the group checked both ways: the builds where a record that says it changes more
 * than the message, and the kinds of text the builds print.
 */
async function comparedOf(
  builds: readonly Build[],
  shape: KeyShape,
  check: typeof checkBuild = checkBuild,
): Promise<{ readonly differing: string[]; readonly seen: string[] }> {
  const differing: string[] = []
  const seen = new Set<string>()
  for (const build of builds) {
    const project = await build.make(shape)
    if (!hasRecord(project, build.distDir)) continue
    const version = nextVersion(project.dir)
    const message = new Set([nextUnreadableVersion(version), nextUnreadableVersionStop(version)])
    for (const value of VALUES) {
      const { absent, yes } = await bothRecords(project, build, value, check)
      const others = absent.calls.filter(({ text }) => !message.has(text))
      const isOfTheMessage = others.length < absent.calls.length
      const isSame = isOfTheMessage
        ? isDeepStrictEqual(yes.calls, others)
        : isDeepStrictEqual(yes, absent)
      if (!isSame) differing.push(`${build.name}, ${value}`)
      if (isOfTheMessage) seen.add('the message')
      for (const { text } of others) seen.add(kindOf(text, value, project, build.distDir))
    }
    project.remove()
  }
  return { differing, seen: [...seen] }
}

describe('AC-layer-order-default-51: a record that does not say it silences nothing', () => {
  it('AC-layer-order-default-51: the record the plugin wrote is silent, and the same record without the field, or with false, prints the message once, or stops', async () => {
    const project = await mixedBuild()

    expect(await bothOf(project)).toEqual(SILENT_UNDER_BOTH)
    for (const says of [undefined, false]) {
      setSays(project, says)

      expect(await bothOf(project), String(says)).toEqual(PRINTS)
    }
  })

  it('AC-layer-order-default-51: neither copy is taken for a build with no record', async () => {
    const project = await mixedBuild()
    for (const says of [undefined, false]) {
      setSays(project, says)
      const recorded = await recording(() => checkBuild(hookMetadata(project), OPTIONS, {}))

      expect(recorded.calls.map(({ text }) => text)).not.toContain(NO_RECORD)
      expect(recorded.calls).toHaveLength(1)
    }
  })
})

/**
 * The kinds of text each group of builds prints, so each is seen.
 */
const SEEN: Readonly<Record<string, readonly string[]>> = {
  'the recorded builds': [
    'the message',
    'external',
    'inline css',
    'inversion',
    'missing',
    'some',
    'unreadable',
  ],
  'the whole-reading table': ['external', 'inversion', 'missing', 'other', 'some'],
  'the stylesheets outside the layouts and page': ['the message', 'inversion', 'other'],
  'the builds that read nothing from a page': ['the message', 'no manifest', 'unreadable'],
}

describe('AC-layer-order-default-51: a record that says it silences the one message', () => {
  describe.each(SHAPES)('%s keys', (shape) => {
    // The fixtures outside the layouts and page are some hundreds, and the record is the same under
    // either bundler's keys, so they run under one.
    const groups = Object.entries(BUILD_GROUPS).filter(
      ([group]) => shape === 'turbopack' || group !== PLACED_GROUP,
    )
    it.each(groups)(
      'AC-layer-order-default-51: over %s, no other text, channel or order differs from the same record without the field',
      async (group, builds) => {
        const { differing, seen } = await comparedOf(builds(), shape)

        expect(differing).toEqual([])
        expect(seen).toEqual(expect.arrayContaining([...SEEN[group]!]))
      },
    )
  })
})

/**
 * The field silencing something beside the message, each way by itself.
 */
const SILENCED: Readonly<Record<string, readonly [find: string, replacement: string]>> = {
  'the routes listed under a reason': [
    'const warnings = warningsOf(listed, distDir)',
    'const warnings = isAppRouterWithoutNave ? [] : warningsOf(listed, distDir)',
  ],
  'the manifest files that cannot be read': [
    'if (unread.length > 0) warnings',
    'if (!isAppRouterWithoutNave && unread.length > 0) warnings',
  ],
  'the inversions': [
    "if (uncheckedLayerOrder === 'warn') return { stops, warnings }",
    "if (isAppRouterWithoutNave) stops.length = 0\n  if (uncheckedLayerOrder === 'warn') return { stops, warnings }",
  ],
}

describe('AC-layer-order-default-51: each mistake in the check is caught', () => {
  it('AC-layer-order-default-51: an absent field read as yes: the record of an earlier version is silent', async () => {
    const { checkBuild: check } = await loadStrictVariant({
      hook: [['record.isAppRouterWithoutNave)', 'record.isAppRouterWithoutNave ?? true)']],
    })
    const project = await mixedBuild()
    setSays(project, undefined)

    expect(await bothOf(project, check)).toEqual(SILENT_UNDER_BOTH)
    expect(await bothOf(project)).toEqual(PRINTS)
  })

  it.each(Object.entries(SILENCED))(
    'AC-layer-order-default-51: the field silences %s too: some build differs',
    async (_what, edit) => {
      const { checkBuild: check } = await loadStrictVariant({ 'layer-order': [edit] })
      const { differing } = await comparedOf(
        BUILD_GROUPS['the recorded builds']!(),
        'turbopack',
        check,
      )

      expect(differing).not.toEqual([])
    },
  )
})

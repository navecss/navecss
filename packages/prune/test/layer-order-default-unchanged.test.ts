/**
 * AC-layer-order-default-10 on synthetic builds: a build that has nothing to do with a stylesheet
 * outside a route's layouts and page prints what it printed before the check judged one, on the
 * same channels and in the same order, and ends the same way, under both values of the option. The
 * records are of the release before and are never taken from this tree.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { runInNewContext } from 'node:vm'
import { afterAll, describe, expect, it } from 'vitest'

import type { Recorded } from './helpers/layer-order-record.ts'
import type { Project } from './helpers/project.ts'

import { checkBuild } from '../src/hook.ts'
import { hookMetadata } from './helpers/build-output.ts'
import { BASE_BUILDS, BASE_VALUES, recordOfBuild } from './helpers/layer-order-base-builds.ts'
import { DESCRIBED } from './helpers/layer-order-base-described.ts'
import { hasOtherSheet, inventory } from './helpers/layer-order-base-inventory.ts'
import { isLine, LAYER_ORDER, lineFault } from './helpers/layer-order-line.ts'
import { OPTIONS, SHAPES } from './helpers/layer-order-next.ts'
import { comparisonOf, countCompared, registerParity } from './helpers/layer-order-parity.ts'
import { recordingAll } from './helpers/layer-order-record.ts'
import { ownManifests } from './helpers/layer-order-strict-synth-builds.ts'
import { buildRow, rowOf } from './helpers/layer-order-strict-synth.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'
import { loadStrictVariant, removeStrictVariants } from './layer-order-strict-synth-variant.ts'

registerIsolation()
registerParity()

afterAll(removeStrictVariants)

const SCRIPT = path.join(import.meta.dirname, 'support/record-layer-order-base.ts')
const BASE = JSON.parse(
  readFileSync(path.join(import.meta.dirname, 'fixtures/layer-order-base.json'), 'utf8'),
) as {
  readonly apps: Readonly<Record<string, unknown>>
  readonly base: string
  readonly builds: Readonly<Record<string, Recorded>>
  readonly script: string
}

const APPENDED = [
  "register some of Nave's seven layers and not all, and",
  "register some of Nave's seven layers and not all,, and",
] as const
const SWAPPED = [
  "if (uncheckedLayerOrder === 'warn') return { stops, warnings }",
  "if (uncheckedLayerOrder === 'warn') return { stops, warnings: warnings.toReversed() }",
] as const

/**
 * Every record of the synthetic builds: its key, and what makes it with a given check.
 */
const RECORDS = Object.entries(BASE_BUILDS).flatMap(([name, build]) =>
  SHAPES.flatMap((shape) =>
    Object.entries(BASE_VALUES).map(([value, config]) => ({
      build,
      config,
      key: `${name} | ${shape} | ${value}`,
      shape,
      record: (run: typeof checkBuild) => recordOfBuild(run, build, shape, config),
    })),
  ),
)

/**
 * The one text of these builds that changed after the release before: the warning that names the
 * files the check could take no route from, which now covers more than a file it could not read. Its
 * stop said so already.
 */
const REWORDED = [
  'that the build could not read: ',
  'from which the build could read no route: ',
] as const

/**
 * What the build prints: the record, with that one warning in its present words.
 */
function expectedOf(key: string): Recorded {
  const base = BASE.builds[key]!
  if (!key.startsWith('a manifest that cannot be read | ') || !key.endsWith(' | default')) {
    return base
  }
  const calls = base.calls.map((call) => ({ ...call, text: call.text.replace(...REWORDED) }))
  return { ...base, calls }
}

/**
 * The keys of the records that `run` gives another output for.
 */
async function changedBy(run: typeof checkBuild): Promise<string[]> {
  const changed: string[] = []
  for (const { key, record } of RECORDS) {
    if (JSON.stringify(await record(run)) !== JSON.stringify(expectedOf(key))) changed.push(key)
  }
  return changed
}

/**
 * The manifests of a build that list a stylesheet under an entry that is neither a layout nor the
 * route's page. A file that is not a script lists nothing.
 */
function judgedManifests(project: Project): string[] {
  const app = path.join(project.dir, '.next/server/app')
  return ownManifests(project).filter((file) => {
    const scope: { __RSC_MANIFEST?: Record<string, { entryCSSFiles?: Record<string, never[]> }> } =
      {}
    try {
      runInNewContext(readFileSync(file, 'utf8'), scope)
    } catch {
      return false
    }
    const dir = path.relative(app, path.dirname(file))
    return Object.values(scope.__RSC_MANIFEST ?? {}).some(({ entryCSSFiles = {} }) =>
      hasOtherSheet({
        dir,
        entries: Object.fromEntries(
          Object.entries(entryCSSFiles).map(([key, files]) => [
            key.slice(key.lastIndexOf('/app/') + '/app/'.length),
            files,
          ]),
        ),
      }),
    )
  })
}

/**
 * Runs the recording script over `checkout`, which must refuse it: what it prints.
 */
function refusal(checkout: string): string {
  try {
    execFileSync(process.execPath, [SCRIPT, checkout], { encoding: 'utf8', stdio: 'pipe' })
  } catch (error) {
    return (error as { stderr: string }).stderr
  }
  return 'recorded'
}

describe('AC-layer-order-default-10: a build with no stylesheet outside the layouts and page prints what it printed before', () => {
  it('AC-layer-order-default-10: the records are of the release before, one for each build and value, and of the script beside them', () => {
    const script = createHash('sha256').update(readFileSync(SCRIPT)).digest('hex')

    expect(BASE.base).toBe('cb82f1469509410829685dd2f3b6a66b872db7f4')
    expect(BASE.script).toBe(`sha256-${script}`)
    expect(Object.keys(BASE.builds)).toEqual(RECORDS.map(({ key }) => key))
  })

  it.each(RECORDS)(
    'AC-layer-order-default-10: $key: the same calls, channels, order, bytes and outcome',
    async ({ key, record }) => {
      expect(await record(checkBuild)).toEqual(expectedOf(key))
    },
  )

  it('AC-layer-order-default-10: the one line these records leave out follows the warnings of each default record that has one, once, and is in no other', async () => {
    const withLine: string[] = []
    for (const { build, config: given, key, shape } of RECORDS) {
      const { config = {}, make, options = OPTIONS } = build
      const metadata = hookMetadata(await make(shape))
      const { calls } = await recordingAll(() =>
        checkBuild(metadata, options, { ...config, ...given }),
      )

      expect(lineFault(calls), key).toBeUndefined()
      if (calls.some(({ text }) => isLine(text))) withLine.push(key)
    }
    const warned = Object.entries(BASE.builds)
      .filter(([, { calls }]) =>
        calls.some(({ channel, text }) => channel === 'console.warn' && LAYER_ORDER.test(text)),
      )
      .map(([key]) => key)

    expect(withLine.length).toBeGreaterThan(0)
    expect(withLine.every((key) => key.endsWith(' | default'))).toBe(true)
    expect(withLine).toEqual(warned)
  })

  it('AC-layer-order-default-10: one warning of the records is reworded, in one build for each bundler, and nothing else is', () => {
    const reworded = Object.keys(BASE.builds).filter(
      (key) => JSON.stringify(expectedOf(key)) !== JSON.stringify(BASE.builds[key]),
    )

    expect(reworded).toEqual([
      'a manifest that cannot be read | turbopack | default',
      'a manifest that cannot be read | webpack | default',
    ])
  })

  it('AC-layer-order-default-10: no build of the list has a manifest that lists a stylesheet outside the layouts and page, and control: a row that does is seen', async () => {
    for (const shape of SHAPES) {
      for (const [name, build] of Object.entries(BASE_BUILDS)) {
        const project = await build.make(shape)

        expect(judgedManifests(project), name).toEqual([])
      }

      const judged = await buildRow(rowOf('d template'), shape)

      expect(judgedManifests(judged)).toHaveLength(1)
    }
  })

  it('AC-layer-order-default-20: the two values name the same things for each build of the list', async () => {
    const apart: string[] = []
    for (const shape of SHAPES) {
      for (const [name, { config = {}, make, options = OPTIONS }] of Object.entries(BASE_BUILDS)) {
        const compared = await comparisonOf({ config, options, project: await make(shape) })
        if (compared === 'apart') apart.push(`${name} (${shape})`)
      }
    }

    expect(apart).toEqual([])
    countCompared(Object.keys(BASE_BUILDS).length * SHAPES.length)
  })

  it('AC-layer-order-default-10: every other layer order fixture of the tests is described, and control: one in neither list is named', () => {
    const found = inventory()
    const appNames = Object.keys(BASE.apps).map((key) => key.split(' | ', 1)[0]!)
    const recorded = [...Object.keys(BASE_BUILDS), ...appNames]
    const listed = new Set([...recorded, ...Object.keys(DESCRIBED)])
    const missing = (names: readonly string[]): string[] =>
      names.filter((name) => !listed.has(name))

    expect(missing(found)).toEqual([])
    expect(missing([...found, 'helper writeSomethingNew'])).toEqual(['helper writeSomethingNew'])
    expect(Object.keys(DESCRIBED).filter((name) => !found.includes(name))).toEqual([])
    for (const [name, { by = [], like = [] }] of Object.entries(DESCRIBED)) {
      expect([...by, ...like], name).not.toEqual([])
      expect(recorded, name).toEqual(expect.arrayContaining([...like]))
    }
  })

  it('AC-layer-order-default-10: the script refuses a checkout that is not the base', () => {
    const checkout = mkdtempSync(path.join(tmpdir(), 'nave-not-base-'))
    const git = (...args: readonly string[]): string =>
      execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8', stdio: 'pipe' })
    try {
      git('init', '--quiet')
      git(
        '-c',
        'user.name=t',
        '-c',
        'user.email=t@example.com',
        'commit',
        '--quiet',
        '--allow-empty',
        '--no-verify',
        '-m',
        'x',
      )

      expect(refusal(checkout)).toMatch(/not at the base/u)
    } finally {
      rmSync(checkout, { force: true, recursive: true })
    }
  })

  it('AC-layer-order-default-10: control: one character appended to one warning, and two warnings swapped, are each seen', async () => {
    const appended = await loadStrictVariant({ 'layer-order-texts': [APPENDED] })
    const swapped = await loadStrictVariant({ 'layer-order': [SWAPPED] })

    expect(await changedBy(appended.checkBuild)).toContain('row e | turbopack | default')
    expect(await changedBy(swapped.checkBuild)).not.toEqual([])
    expect(await changedBy(checkBuild)).toEqual([])
  })
})

/**
 * What the rows of a stylesheet outside a route's layouts and page share: a fixture as data, the
 * build it doctors in either bundler's key shape, what the check says of it under each value of
 * `uncheckedLayerOrder`, and the reasons and slots read back out of what it said. A template, a
 * boundary or a slot is called an entry here. Not a test file and registers no tests.
 */
import type { LayerOrderCheck, UncheckedLayerOrder } from '../../src/layer-order.ts'
import type { BuildSpec, KeyShape, RouteSpec } from './layer-order-next.ts'
import type { Project } from './project.ts'

import {
  nextExternalImportStop,
  nextMissingFileStop,
  nextOtherEntryStop,
  nextSomeLayersStop,
  nextUnreadableManifestStop,
  nextUnreadableVersionStop,
} from '../../src/layer-order-stops.ts'
import {
  nextExternalImport,
  nextInversion,
  nextMissingFile,
  nextOtherEntry,
  nextSomeLayers,
  nextUnreadableManifest,
  nextUnreadableVersion,
} from '../../src/layer-order-texts.ts'
import { checkLayerOrder } from '../../src/layer-order.ts'
import { NEXT_VERSION, SHAPES, writeBuilt } from './layer-order-next.ts'
import { makeProject } from './plugin-fixtures.ts'

const DIST = '.next'

export const SEVEN: readonly string[] = [
  'tokens.defaults',
  'tokens.presets',
  'reset',
  'atomic',
  'components.nave',
  'components.consumer',
  'overrides',
]
export const STATEMENT = `@layer ${SEVEN.join(', ')};`

export type Reason = 'external' | 'missing' | 'other' | 'some' | 'unreadable' | 'version'

/**
 * What the check says of a fixture: an inversion that stops the build, or a listing under a
 * reason, with what it lists (`/shop (app/shop/loading)`, or, for unreadable manifests, their
 * files), or, for the build-level reason, nothing.
 */
export type Said =
  | {
      readonly kind: 'inversion'
      readonly layer: string
      readonly layout: string
      readonly route: string
      readonly stylesheet: string
    }
  | { readonly kind: Reason; readonly listed: readonly string[] }

/**
 * A build, what is changed in it after it is written, and what the check says of it.
 */
export interface Fixture {
  readonly name: string
  readonly routes: readonly RouteSpec[]
  readonly sheets?: BuildSpec['sheets']
  readonly prepare?: (project: Project) => void
  readonly says: readonly Said[]
}

/**
 * The file name of a stylesheet of a fixture.
 */
export function sheet(name: string): string {
  return `static/chunks/placed-${name}.css`
}

/**
 * Writes the fixture as a build in the bundler's key shape, with no plugin run over it.
 */
export function buildFixture(fixture: Fixture, shape: KeyShape): Project {
  const project = makeProject()
  writeBuilt(project, { shape, routes: fixture.routes, sheets: fixture.sheets ?? {} })
  fixture.prepare?.(project)
  return project
}

const REASONS: Readonly<
  Record<
    Reason,
    Record<UncheckedLayerOrder, (listed: readonly string[], version: string) => string>
  >
> = {
  external: { warn: nextExternalImport, error: nextExternalImportStop },
  missing: {
    warn: (listed) => nextMissingFile(listed, DIST),
    error: (listed) => nextMissingFileStop(listed, DIST),
  },
  other: { warn: nextOtherEntry, error: nextOtherEntryStop },
  some: { warn: nextSomeLayers, error: nextSomeLayersStop },
  unreadable: {
    warn: (listed, version) => nextUnreadableManifest(listed, DIST, version),
    error: (listed, version) => nextUnreadableManifestStop(listed, DIST, version),
  },
  version: {
    warn: (_listed, version) => nextUnreadableVersion(version),
    error: (_listed, version) => nextUnreadableVersionStop(version),
  },
}

/**
 * The text of a reason under a value of the option, with its slots filled.
 */
export function textOf(
  reason: Reason,
  value: UncheckedLayerOrder,
  listed: readonly string[],
): string {
  return REASONS[reason][value](listed, NEXT_VERSION)
}

/**
 * What the check returns for a fixture that says `says`, under a value of the option.
 */
export function expectedCheck(says: readonly Said[], value: UncheckedLayerOrder): LayerOrderCheck {
  const inversions = says.flatMap((said) =>
    said.kind === 'inversion' ? [nextInversion({ ...said, conditions: [] })] : [],
  )
  const reasons = says.flatMap((said) =>
    said.kind === 'inversion' ? [] : [textOf(said.kind, value, said.listed)],
  )
  return value === 'warn'
    ? { stops: inversions, warnings: reasons }
    : { stops: [...inversions, ...reasons], warnings: [] }
}

/**
 * What the check says of the fixture on a key shape, under a value of the option. `check` is the
 * real one unless a scratch copy is given.
 */
export function runFixture(
  fixture: Fixture,
  shape: KeyShape,
  value: UncheckedLayerOrder,
  check: typeof checkLayerOrder = checkLayerOrder,
): LayerOrderCheck {
  return check(buildFixture(fixture, shape).dir, DIST, value)
}

/**
 * How a text opens, up to the routes and what it lists beside them.
 */
function openingOf(text: string): string {
  return text
    .replace("with uncheckedLayerOrder: 'error', the build stops because ", '')
    .slice(0, 170)
}

/**
 * The fixtures of which the check does not say what they state, on some key shape or value: each
 * by its name, with how each text it printed opens. An empty object is every fixture as stated.
 */
export function differences(
  fixtures: readonly Fixture[],
  check: typeof checkLayerOrder = checkLayerOrder,
  values: readonly UncheckedLayerOrder[] = ['warn', 'error'],
): Record<string, string[]> {
  const cases = fixtures.flatMap((fixture) => SHAPES.map((shape) => ({ fixture, shape })))
  const found: Record<string, string[]> = {}
  for (const { fixture, shape } of cases) {
    const { dir, remove } = buildFixture(fixture, shape)
    for (const value of values) {
      const said = check(dir, DIST, value)
      if (JSON.stringify(said) !== JSON.stringify(expectedCheck(fixture.says, value))) {
        found[`${fixture.name} (${shape}, ${value})`] = [
          ...said.stops.map((text) => `stop: ${openingOf(text)}`),
          ...said.warnings.map((text) => `warning: ${openingOf(text)}`),
        ]
      }
    }
    remove()
  }
  return found
}

const LISTING = /on \d+ App Router routes?: (.*?)\. (?:Each|Their|Next\.js lists) /u

/**
 * The reason and the slots of one text the check printed under a value of the option, read by
 * calling each reason's own text with the slots the text lists: a text that is none of them, byte
 * for byte, fails.
 */
function saidIn(text: string, value: UncheckedLayerOrder): string {
  const listed = LISTING.exec(text)?.[1]
    ?.split(', /')
    .map((route, index) => (index === 0 ? route : `/${route}`))
  const reason = (Object.keys(REASONS) as Reason[]).find(
    (name) => textOf(name, value, listed ?? []) === text,
  )
  if (reason === undefined) throw new Error(`no reason prints this under '${value}': ${text}`)
  return `${reason}: ${(listed ?? []).join(' | ')}`
}

/**
 * The reasons and slots the default warns about, those the opt-in stops on, and the inversions of
 * each.
 */
export function paritySets(
  underDefault: LayerOrderCheck,
  underOptIn: LayerOrderCheck,
): {
  readonly inversions: readonly [readonly string[], readonly string[]]
  readonly named: readonly [readonly string[], readonly string[]]
} {
  const inversions = underDefault.stops
  const rest = underOptIn.stops.slice(inversions.length)
  return {
    inversions: [inversions, underOptIn.stops.slice(0, inversions.length)],
    named: [
      underDefault.warnings.map((text) => saidIn(text, 'warn')),
      rest.map((text) => saidIn(text, 'error')),
    ],
  }
}

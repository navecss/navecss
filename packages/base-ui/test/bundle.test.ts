import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { rolldown } from 'rolldown'
import { describe, expect, it } from 'vitest'

import { readBaseUiTypes } from '../scripts/wrappers/read-types.ts'
import { DIST_DIR } from './support/dist.ts'
import { FEEDBACK_KEYS, FEEDBACK_SUBPATHS, FEEDBACK_TOP } from './support/feedback-subpaths.ts'
import { isLeftOut } from './support/left-out.ts'
import { PACKAGE_DIR } from './support/stylesheet.ts'
import { COMPLETION_SUBPATHS, SINGLE_COMPONENT, topName } from './support/subpaths.ts'
import { tableP } from './support/table-p.ts'

const WORK = path.join(PACKAGE_DIR, 'node_modules/.cache/bundle-tests')

/**
 * The minified size of a consumer entry bundled by rolldown, with React left external. `dist` is
 * the built package `@navecss/base-ui` resolves to.
 */
const sizeOf = async (name: string, source: string, dist: string = DIST_DIR): Promise<number> => {
  mkdirSync(WORK, { recursive: true })
  const entry = path.join(WORK, `${name}.js`)
  writeFileSync(entry, source)
  const bundle = await rolldown({
    external: /^react(?:-dom)?(?:\/|$)/,
    input: entry,
    logLevel: 'silent',
    resolve: { alias: { '@navecss/base-ui': dist } },
  })
  const { output } = await bundle.generate({ format: 'esm', minify: true })
  return output[0].code.length
}

const entry = (specifier: string, top: string, parts: readonly string[]): string =>
  `import { ${top} } from '${specifier}'\nconsole.log(${parts.map((part) => `${top}.${part}`).join(', ')})\n`

/**
 * An entry for `Menubar`, which is one component with no parts: it is used with a menu's trigger,
 * and `extra` names more parts of `Menu`.
 */
const menubarEntry = (specifier: string, extra: readonly string[]): string =>
  `import { Menubar } from '${specifier}/menubar'\nimport { Menu } from '${specifier}/menu'\n` +
  `console.log(${['Menubar', 'Menu.Trigger', ...extra.map((part) => `Menu.${part}`)].join(', ')})\n`

/**
 * The functions of `part.js` that the built modules of these parts (`toolbar/Button`) wrap them
 * with. A part passed through as Base UI's own is wrapped with none.
 */
const wrappersOf = (dist: string, used: readonly string[]): string[] => {
  const wrappers = used.flatMap((usedPart) => {
    const [subpath = '', part = ''] = usedPart.split('/', 2)
    const source = readFileSync(path.join(dist, subpath, 'parts.generated.js'), 'utf8')
    const line = source.split('\n').find((text) => text.startsWith(`export const ${part} =`))
    if (line === undefined) throw new Error(`${usedPart} is not a part the package builds`)
    return /\bwrap\w*Part\b/.exec(line)?.[0] ?? []
  })
  return [...new Set(wrappers)]
}

/**
 * What the wrapper helper costs a bundle on its own: the functions of the built `part.js` that
 * `wrappers` names, minified, with React external. Any wrapped part pays it once. It is measured
 * with the functions a bundle uses, because a bundler drops the branches the others need: rolldown
 * 1.6 halves the helper of a bundle that only calls `wrapPart`.
 */
const helperCost = (
  dist: string,
  name: string,
  wrappers: readonly string[] = ['wrapPart'],
): Promise<number> =>
  sizeOf(
    `${name}-helper`,
    `import { ${wrappers.join(', ')} } from '${path.join(dist, 'part.js')}'\nconsole.log(${wrappers.join(', ')})\n`,
    dist,
  )

/**
 * Every function the built `part.js` of `dist` exports, read from the module itself so that a
 * wrapper added later counts towards the ceiling too.
 */
const everyWrapper = async (dist: string): Promise<string[]> => {
  const helper = (await import(/* @vite-ignore */ path.join(dist, 'part.js'))) as object
  return Object.entries(helper).flatMap(([name, value]) =>
    typeof value === 'function' ? [name] : [],
  )
}

// The helper is the wrapper's one fixed cost, and the other bounds are measured against it, so it
// is held to a ceiling of its own.
const HELPER_CEILING = 1024

// What the used, wrapped part may add besides the helper: its call and its class string.
const SLACK = 120

/**
 * What a component is measured with: the parts outside its pair, and the consumer entry that uses
 * its pair and, besides, some more parts, from Base UI (`bare`) or from this package (`wrapped`).
 * `used` names the pair as `subpath/Part`.
 */
interface Subject {
  readonly entry: (side: 'bare' | 'wrapped', extra: readonly string[]) => string
  readonly label: string
  readonly others: readonly string[]
  readonly used: readonly string[]
}

/**
 * The subject of a component with a namespace of parts: its pair is its Root plus its Popup (or,
 * without one, its first styled part), and every other part of its namespace is left unused.
 */
const subjectOf = async (subpath: string): Promise<Subject | undefined> => {
  const top = topName(subpath)
  const keys = Object.keys(
    ((await import(/* @vite-ignore */ `@base-ui/react/${subpath}`)) as Record<string, object>)[
      top
    ] ?? {},
  ).filter((key) => !isLeftOut(`${top}.${key}`))
  const styled = keys.includes('Popup')
    ? 'Popup'
    : keys.find((key) => key !== 'Root' && tableP.has(`${top}.${key}`))
  if (styled === undefined || !keys.includes('Root')) {
    return undefined
  }
  const pair = ['Root', styled]
  return {
    entry: (side, extra) =>
      entry(side === 'bare' ? `@base-ui/react/${subpath}` : `@navecss/base-ui/${subpath}`, top, [
        ...pair,
        ...extra,
      ]),
    label: subpath,
    others: keys.filter((key) => !pair.includes(key)),
    used: pair.map((part) => `${subpath}/${part}`),
  }
}

/**
 * The subject of `Menubar`: its pair is `Menubar` and `Menu.Trigger`, and the other parts of `Menu`
 * are left unused.
 */
const menubarSubject = async (): Promise<Subject> => {
  const menu = ((await import('@base-ui/react/menu')) as { Menu: Record<string, unknown> }).Menu
  return {
    entry: (side, extra) =>
      menubarEntry(side === 'bare' ? '@base-ui/react' : '@navecss/base-ui', extra),
    label: 'menubar',
    others: Object.keys(menu).filter((key) => key !== 'Trigger' && !isLeftOut(`Menu.${key}`)),
    used: ['menubar/Menubar', 'menu/Trigger'],
  }
}

/**
 * Where a component's wrapper breaks the bound, by the clause it breaks. With (a) the pair from
 * Base UI, (b) as (a) plus one more part P, (c) the pair from the wrapper and (d) as (c) plus P:
 * the second clause is that (c) costs no more than the helper and the used parts' own calls over
 * (a); the third is that, for every P, (d) adds at least half of what (b) adds, which compares the
 * wrapper with itself, so the helper's cost cancels and a small part is checked as well as a
 * large one.
 */
const bundleProblems = async (
  subject: Subject | undefined,
  dist: string,
  name: string,
): Promise<{ second: string[]; third: string[] }> => {
  if (subject === undefined) {
    return { second: [`${name}: no Root and styled part to measure`], third: [] }
  }
  const { label, others, used } = subject
  const helper = await helperCost(dist, name, wrappersOf(dist, used))
  const a = await sizeOf(`${name}-a`, subject.entry('bare', []), dist)
  const c = await sizeOf(`${name}-c`, subject.entry('wrapped', []), dist)
  const second =
    c - a > helper + SLACK ? [`${label}: c-a ${c - a} > helper ${helper} + ${SLACK}`] : []
  const third: string[] = []
  for (const part of others) {
    const b = await sizeOf(`${name}-b`, subject.entry('bare', [part]), dist)
    const d = await sizeOf(`${name}-d`, subject.entry('wrapped', [part]), dist)
    if (d - c < (b - a) / 2) {
      third.push(`${label}.${part}: d-c ${d - c} < (b-a)/2 ${(b - a) / 2}`)
    }
  }
  return { second, third }
}

/**
 * A copy of the built package for a control to damage: the helper and one component's modules.
 */
const scratchDist = (name: string, subpath: string): string => {
  const copy = path.join(WORK, name)
  rmSync(copy, { force: true, recursive: true })
  mkdirSync(copy, { recursive: true })
  cpSync(path.join(DIST_DIR, 'part.js'), path.join(copy, 'part.js'))
  cpSync(path.join(DIST_DIR, subpath), path.join(copy, subpath), { recursive: true })
  return copy
}

describe("AC-base-ui-bridge-39 and AC-base-ui-overlay-completion-43: an unused part is dropped by the consumer's bundler", () => {
  // Components with a Root, a styled part and a part to leave unused: the ones of three or more
  // parts. A component of two has no part left over to drop. The seven of the feedback and
  // navigation release are measured below, with pairs written out.
  const subpaths = readBaseUiTypes('current')
    .filter(({ parts, subpath }) => !SINGLE_COMPONENT.has(subpath) && parts.length >= 3)
    .map(({ subpath }) => subpath)
    .filter((subpath) => !(FEEDBACK_SUBPATHS as readonly string[]).includes(subpath))

  it('covers the components that have a part to leave unused, one pair for each of the six but Menubar', () => {
    expect(subpaths).toEqual([
      'dialog',
      'popover',
      'menu',
      'select',
      'tooltip',
      'accordion',
      'collapsible',
      'tabs',
      'number-field',
      'field',
      'slider',
      'toolbar',
      'alert-dialog',
      'context-menu',
      'preview-card',
      'combobox',
      'autocomplete',
    ])
    expect(COMPLETION_SUBPATHS.filter((subpath) => !subpaths.includes(subpath))).toEqual([
      'menubar',
    ])
  })

  it(`keeps the helper at most ${HELPER_CEILING} bytes`, async () => {
    expect(await helperCost(DIST_DIR, 'built', await everyWrapper(DIST_DIR))).toBeLessThanOrEqual(
      HELPER_CEILING,
    )
  })

  it('control: a large wrapper function added to the helper counts towards its ceiling', async () => {
    const dist = scratchDist('large-wrapper', 'dialog')
    const helperFile = path.join(dist, 'part.js')
    writeFileSync(
      helperFile,
      `${readFileSync(helperFile, 'utf8')}export const wrapLargePart = () => '${'x'.repeat(HELPER_CEILING)}'\n`,
    )
    expect(await helperCost(dist, 'large-wrapper', await everyWrapper(dist))).toBeGreaterThan(
      HELPER_CEILING,
    )
  })

  for (const subpath of subpaths) {
    it(
      `${subpath}: the wrapper adds the helper and its own calls, and drops every unused part`,
      { timeout: 300_000 },
      async () => {
        const { second, third } = await bundleProblems(await subjectOf(subpath), DIST_DIR, subpath)
        expect([...second, ...third]).toEqual([])
      },
    )
  }

  it(
    'menubar: the pair is Menubar and Menu.Trigger, and the wrapper adds the helper and its own calls and drops every other part of Menu',
    { timeout: 300_000 },
    async () => {
      const subject = await menubarSubject()
      expect(subject.others.length).toBeGreaterThan(0)
      expect(subject.entry('wrapped', [])).toContain('@navecss/base-ui/menubar')
      const { second, third } = await bundleProblems(subject, DIST_DIR, 'menubar')
      expect([...second, ...third]).toEqual([])
    },
  )

  it(
    'control: a helper that keeps a whole component at module scope is reported, by its size and for every other part of the component',
    { timeout: 300_000 },
    async () => {
      const dist = scratchDist('retaining-helper', 'dialog')
      const helperFile = path.join(dist, 'part.js')
      writeFileSync(
        helperFile,
        `import { Dialog } from '@base-ui/react/dialog'\nglobalThis.retained = Dialog\n${readFileSync(helperFile, 'utf8')}`,
      )
      const helper = await helperCost(dist, 'retaining')
      expect(helper).toBeGreaterThan(HELPER_CEILING)
      const subject = await subjectOf('dialog')
      const { third } = await bundleProblems(subject, dist, 'retaining')
      const kept = subject?.others.map((part) => `dialog.${part}`)
      expect(third.map((problem) => problem.split(':', 1)[0])).toEqual(kept)
    },
  )

  it(
    'control: a pass-through written as a plain property is reported where the bundler cannot drop it',
    { timeout: 300_000 },
    async () => {
      const dist = scratchDist('plain-properties', 'popover')
      const modules = path.join(dist, 'popover/parts.generated.js')
      writeFileSync(
        modules,
        readFileSync(modules, 'utf8').replaceAll(
          /\/\*#__PURE__\*\/ \(\(\) => (Base\.\w+)\)\(\)/g,
          '$1',
        ),
      )
      const { second } = await bundleProblems(await subjectOf('popover'), dist, 'plain')
      expect(second).toHaveLength(1)
    },
  )
})

/**
 * The pair each of the seven is measured with: its Root and one styled part. The rest of the
 * namespace is left unused, and the bundler must drop it.
 */
const FEEDBACK_PAIRS: Readonly<Record<string, readonly [string, string]>> = {
  avatar: ['Root', 'Image'],
  meter: ['Root', 'Track'],
  'navigation-menu': ['Root', 'Popup'],
  progress: ['Root', 'Track'],
  'scroll-area': ['Root', 'Viewport'],
  // Toast.Root is a styled part with the longest class string, so the pair is the provider, which
  // is Base UI's own, and the viewport.
  toast: ['Provider', 'Viewport'],
}

const byCodeUnit = (a: string, b: string): number => a.localeCompare(b)

/**
 * The entry that uses Meter.Root and Progress.Root together, and the one that uses one of the two,
 * from Base UI (`bare`) or from this package (`wrapped`).
 */
const bothRoots = (side: 'bare' | 'wrapped'): string => {
  const prefix = side === 'bare' ? '@base-ui/react' : '@navecss/base-ui'
  return `import { Meter } from '${prefix}/meter'\nimport { Progress } from '${prefix}/progress'\nconsole.log(Meter.Root, Progress.Root)\n`
}

const oneRoot = (side: 'bare' | 'wrapped', which: 'Meter' | 'Progress'): string => {
  const prefix = side === 'bare' ? '@base-ui/react' : '@navecss/base-ui'
  return `import { ${which} } from '${prefix}/${which.toLowerCase()}'\nconsole.log(${which}.Root)\n`
}

const feedbackSubject = (subpath: string): Subject => {
  const top = FEEDBACK_TOP[subpath] ?? ''
  const pair = FEEDBACK_PAIRS[subpath] ?? ['Root', 'Root']
  return {
    entry: (side, extra) =>
      entry(side === 'bare' ? `@base-ui/react/${subpath}` : `@navecss/base-ui/${subpath}`, top, [
        ...pair,
        ...extra,
      ]),
    label: subpath,
    others: (FEEDBACK_KEYS[subpath as keyof typeof FEEDBACK_KEYS] ?? []).filter(
      (key) => !pair.includes(key),
    ),
    used: pair.map((part) => `${subpath}/${part}`),
  }
}

describe("AC-base-ui-feedback-navigation-46 (extends AC-base-ui-bridge-39): an unused part of the seven is dropped by the consumer's bundler", () => {
  it('measures one pair per subpath of the seven, and each pair is two parts of its namespace', () => {
    expect(Object.keys(FEEDBACK_PAIRS).toSorted(byCodeUnit)).toEqual(
      FEEDBACK_SUBPATHS.filter((subpath) => subpath !== 'separator').toSorted(byCodeUnit),
    )
    for (const [subpath, pair] of Object.entries(FEEDBACK_PAIRS)) {
      const keys = FEEDBACK_KEYS[subpath as keyof typeof FEEDBACK_KEYS]
      expect(
        pair.every((part) => keys.includes(part)),
        `${subpath} pair`,
      ).toBe(true)
      expect(
        feedbackSubject(subpath).others.length,
        `${subpath} leaves parts unused`,
      ).toBeGreaterThan(0)
    }
  })

  for (const subpath of Object.keys(FEEDBACK_PAIRS)) {
    it(
      `${subpath}: the wrapper adds the helper and its own calls, and drops every unused part`,
      { timeout: 300_000 },
      async () => {
        const { second, third } = await bundleProblems(
          feedbackSubject(subpath),
          DIST_DIR,
          `feedback-${subpath}`,
        )
        expect([...second, ...third]).toEqual([])
      },
    )
  }

  it(
    'separator: a single component, the wrapper adds the helper and its own call',
    { timeout: 300_000 },
    async () => {
      const subject: Subject = {
        entry: (side) =>
          `import { Separator } from '${side === 'bare' ? '@base-ui/react/separator' : '@navecss/base-ui/separator'}'\nconsole.log(Separator)\n`,
        label: 'separator',
        others: [],
        used: ['separator/Separator'],
      }
      const { second, third } = await bundleProblems(subject, DIST_DIR, 'feedback-separator')
      expect([...second, ...third]).toEqual([])
    },
  )

  it(
    'meter and progress: Meter.Root used alone keeps none of Progress, and Progress.Root alone none of Meter',
    { timeout: 300_000 },
    async () => {
      const helper = await helperCost(DIST_DIR, 'feedback-shared')
      for (const [which, other] of [
        ['Meter', 'Progress'],
        ['Progress', 'Meter'],
      ] as const) {
        const a = await sizeOf(`feedback-shared-a-${which}`, oneRoot('bare', which))
        const c = await sizeOf(`feedback-shared-c-${which}`, oneRoot('wrapped', which))
        // The wrapper's Meter.Root alone costs the helper and its own call over Base UI's.
        expect(c - a, `${which}.Root alone`).toBeLessThanOrEqual(helper + SLACK)
        // The other component's Root, added, adds at least half of what it adds to Base UI's own.
        const bareBoth = await sizeOf(`feedback-shared-b-${which}`, bothRoots('bare'))
        const wrappedBoth = await sizeOf(`feedback-shared-d-${which}`, bothRoots('wrapped'))
        const otherAlone = await sizeOf(`feedback-shared-o-${other}`, oneRoot('bare', other))
        expect(otherAlone).toBeGreaterThan(0)
        expect(wrappedBoth - c, `${other}.Root added to ${which}.Root`).toBeGreaterThanOrEqual(
          (bareBoth - a) / 2,
        )
      }
    },
  )

  it(
    'control: a pass-through written as a plain property is reported where the bundler cannot drop it',
    { timeout: 300_000 },
    async () => {
      // Navigation Menu, because the bundler still keeps what its plain properties read. From
      // rolldown 1.5 it drops nearly all of what Toast's do.
      const dist = scratchDist('plain-properties-navigation-menu', 'navigation-menu')
      const modules = path.join(dist, 'navigation-menu/parts.generated.js')
      const text = readFileSync(modules, 'utf8')
      writeFileSync(
        modules,
        text.replaceAll(/\/\*#__PURE__\*\/ \(\(\) => (Base\.\w+)\)\(\)/g, '$1'),
      )
      expect(readFileSync(modules, 'utf8')).not.toBe(text)
      const { second } = await bundleProblems(
        feedbackSubject('navigation-menu'),
        dist,
        'plain-navigation-menu',
      )
      expect(second).toHaveLength(1)
    },
  )
})

// The components that only a Base UI newer than the floor has, each with its pair written out.
describe.each([
  {
    name: 'Password Field',
    others: ['Group', 'Toggle', 'ToggleIndicator'],
    pair: ['Root', 'Input'],
    subpath: 'password-field',
  },
  {
    name: 'Listbox',
    others: ['Label', 'Item', 'ItemIndicator', 'Group', 'GroupLabel'],
    pair: ['Root', 'List'],
    subpath: 'listbox',
  },
])(
  "an unused part of the $name is dropped by the consumer's bundler",
  ({ others, pair, subpath }) => {
    it(
      `${subpath}: the wrapper adds the helper and its own calls, and drops every unused part`,
      { timeout: 300_000 },
      async () => {
        const subject: Subject = {
          entry: (side, extra) =>
            entry(
              `${side === 'bare' ? '@base-ui/react' : '@navecss/base-ui'}/${subpath}`,
              topName(subpath),
              [...pair, ...extra],
            ),
          label: subpath,
          others,
          used: pair.map((part) => `${subpath}/${part}`),
        }
        const { second, third } = await bundleProblems(subject, DIST_DIR, subpath)
        expect([...second, ...third]).toEqual([])
      },
    )
  },
)

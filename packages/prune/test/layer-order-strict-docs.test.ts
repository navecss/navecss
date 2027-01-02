/**
 * AC-layer-order-strict-28, -29 and -33: both READMEs say what `uncheckedLayerOrder: 'error'`
 * stops, what it does not cover and what it costs, beside the layer order check; two minor
 * changesets announce it; and the README additions leave every literal an existing README test
 * pins where it was. Each fact is read by subject, whitespace-loose, and a control removes it from
 * a scratch copy to show the check reads it.
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { changelogEntries } from '../../core/test/helpers/released-changeset.ts'
import {
  brokenAnchors,
  headingsOf,
  PACKAGE_DIR,
  readmeOf,
  REPO_ROOT,
  sectionOf,
  slugOf,
} from './support/readme.ts'

const CORE_DIR = path.join(REPO_ROOT, 'packages/core')
const CHANGESET_DIR = path.join(REPO_ROOT, '.changeset')

const flat = (text: string): string => text.replaceAll(/\s+/gu, ' ')

const pruneReadme = readmeOf(PACKAGE_DIR)
const coreReadme = readmeOf(CORE_DIR)

/**
 * The text under a heading, whitespace-flattened.
 */
function section(readme: string, title: string): string {
  return flat(sectionOf(readme, headingsOf(readme), title))
}

/**
 * Where in a README a fact is read, and the words that state it.
 */
interface Fact {
  readonly subject: string
  readonly where: (readme: string) => string
  readonly words: string
}

const pruneLayerOrder = (readme: string): string => section(readme, 'Layer order')
const pruneOptions = (readme: string): string => section(readme, 'Options')
const coreSetup = (readme: string): string => section(readme, 'Setup')
/**
 * Core's "Layer order" under "Vite plugin setup", whitespace-flattened.
 */
function coreViteLayerOrder(readme: string): string {
  const headings = headingsOf(readme)
  const vite = headings.findIndex((heading) => heading.title === 'Vite plugin setup')
  return flat(sectionOf(readme, headings.slice(vite), 'Layer order'))
}
const coreOptions = (readme: string): string => section(readme, 'Options')

const PRUNE_FACTS: readonly Fact[] = [
  {
    subject: 'the Options row names both values and the default',
    where: pruneOptions,
    words:
      "| `uncheckedLayerOrder` | Whether `next build` stops on an App Router route whose [layer order](#layer-order) it could not check: `'warn'` (the default) prints a warning, `'error'` stops the build. |",
  },
  {
    subject: 'the default warns and goes on, and the opt-in stops instead',
    where: pruneLayerOrder,
    words: "goes on. Under `uncheckedLayerOrder: 'error'`, it stops instead",
  },
  {
    subject: 'each per-route reason stops under the opt-in, with the same fix',
    where: pruneLayerOrder,
    words:
      'each warning above stops the build instead, printed once with the same fix, and so does `experimental.inlineCss`, under which the check does not run',
  },
  {
    subject: 'the flag is read from the config withNave() wraps, not from a wrapper outside it',
    where: pruneLayerOrder,
    words:
      'Set that flag in the config `withNave()` wraps: a wrapper outside `withNave()` that sets it is not seen.',
  },
  {
    subject: 'a route handler is not checked and stops nothing, with experimental.inlineCss too',
    where: pruneLayerOrder,
    words:
      'An app with no App Router page still passes, with that flag set too: a route handler has no page to check.',
  },
  {
    subject: 'an app whose App Router holds only route handlers prints nothing',
    where: pruneLayerOrder,
    words:
      'A build with no App Router page of its own prints nothing, even when its App Router holds route handlers.',
  },
  {
    subject: 'an inversion stops under both values, and a silent pass still passes',
    where: pruneLayerOrder,
    words:
      'An inversion stops the build under both values, and a route that passes in silence still passes.',
  },
  {
    subject: 'what the opt-in leaves unchecked',
    where: pruneLayerOrder,
    words: 'The rest of the list above stays unchecked under both.',
  },
  {
    subject: 'which boundary, template or slot stylesheet is named',
    where: pruneLayerOrder,
    words:
      "A stylesheet that registers one of Nave's layers, in a `template`, a `loading`, `error` or `not-found` boundary, a parallel-route slot or any other entry that is neither a layout nor the page.",
  },
  {
    subject: 'it is ignored when the layouts above it register all seven first',
    where: pruneLayerOrder,
    words: 'It is ignored if those layouts register all seven first, outside any condition.',
  },
  {
    subject:
      'it is ignored when it orders itself over layouts and a page that do the same, or register nothing',
    where: pruneLayerOrder,
    words:
      "So is one that opens with `@import url('@navecss/core/layers');`, if the layouts and the page also register all seven first, or none.",
  },
  {
    subject: 'a stylesheet the build cannot read whole keeps the route a warning',
    where: pruneLayerOrder,
    words:
      'or that the build cannot read whole, may come ahead of it: that route gets the warning.',
  },
  {
    subject: 'the fix for an entry below the root layout',
    where: pruneLayerOrder,
    words:
      'the warning names the entry, and this clears it: make `@navecss/core/layers` the first import of the root layout.',
  },
  {
    subject: 'the fix for an entry above the root layout',
    where: pruneLayerOrder,
    words:
      'That import does not reach an entry above the root layout, as `app/template` is above `app/(shop)/layout`: open its stylesheet with that `@import` too.',
  },
  {
    subject: 'the Pages-Router-only app passes where the build can show it',
    where: pruneLayerOrder,
    words:
      "An app whose Nave CSS only the Pages Router loads passes too, if this package read every stylesheet your App Router loads and none of them registers one of Nave's layers.",
  },
  {
    subject: 'and stops where it cannot',
    where: pruneLayerOrder,
    words:
      "If it did not read them all, or if your App Router loads Nave's CSS only through `next/dynamic`, the build stops.",
  },
  {
    subject: 'what the build does not read',
    where: pruneLayerOrder,
    words:
      'It has not read them all when your App Router brings in a Sass file, an `@import` it cannot follow (a font from another site, say), CSS that does not parse, or Markdown or another file that can bring in CSS and that this package does not read.',
  },
  {
    subject: 'the fix for the Pages-Router-only app',
    where: pruneLayerOrder,
    words: 'first in each App Router root layout: every App Router page then registers all seven',
  },
  {
    subject: 'the unreadable file, the missing file, the missing lists and the version stop',
    where: pruneLayerOrder,
    words: 'Four stops ask you to report them rather than change your app',
  },
  {
    subject: 'the way out on a Next.js upgrade',
    where: pruneLayerOrder,
    words:
      'unset `uncheckedLayerOrder` for the upgrade, or stay on the version of Next.js that last built',
  },
  {
    subject: "the build-level case is keyed on Nave's atoms",
    where: pruneLayerOrder,
    words:
      "If no App Router route registers all seven while the build's CSS holds Nave's atoms, it warns once.",
  },
  {
    subject: 'the stated residual: a list that reads as empty',
    where: pruneLayerOrder,
    words: 'a list that reads as empty cannot be told from a route with no CSS',
  },
]

const CORE_FACTS: readonly Fact[] = [
  {
    subject: 'Setup says each build fails under the opt-in on a page it cannot read',
    where: coreSetup,
    words: "on a page it cannot, it warns, or fails under `uncheckedLayerOrder: 'error'`.",
  },
  {
    subject: 'Options name the option, both values and the default',
    where: coreOptions,
    words: "The Vite plugin also takes `uncheckedLayerOrder`, `'warn'` (the default) or `'error'`",
  },
  {
    subject: 'Options keep the order warning a warning under both values',
    where: coreOptions,
    words: 'the [order warning](#order-inside-a-rule) stays a warning under both values',
  },
  {
    subject: 'Options say the PostCSS plugin and the Lightning CSS adapter take no such option',
    where: coreOptions,
    words:
      'The PostCSS plugin and the Lightning CSS adapter check no layer order and have no such option.',
  },
  {
    subject: 'every page Vite writes is checked, or the build fails',
    where: coreViteLayerOrder,
    words:
      "every HTML page Vite writes is checked, or the build fails: each page the build would warn about fails the build instead, with the warning's fix.",
  },
  {
    subject: 'an inversion fails under both values, and a silent pass still passes',
    where: coreViteLayerOrder,
    words:
      'An inversion fails the build under both values, and a page that passes in silence still passes.',
  },
  {
    subject: 'a client build with no HTML page fails, and who cannot use the opt-in',
    where: coreViteLayerOrder,
    words: 'a client build that writes no HTML page fails too',
  },
  {
    subject: 'frameworks that write their own HTML, and library builds',
    where: coreViteLayerOrder,
    words:
      "a framework that writes its own HTML, such as [Astro](#astro), SvelteKit or Nuxt, and a library build cannot use `'error'`",
  },
  {
    subject: 'a server build is not checked',
    where: coreViteLayerOrder,
    words: 'A server build writes no HTML page by design and is not checked under either value.',
  },
  {
    subject: 'what neither value checks',
    where: coreViteLayerOrder,
    words:
      "Neither value checks CSS that a script adds to a page after it loads, an HTML page another plugin writes after the bundle, such as a prerender step's, or the dev server.",
  },
  {
    subject: "the option applies under atomic: 'all'",
    where: coreViteLayerOrder,
    words: "The option applies under `atomic: 'all'` as under the default.",
  },
]

/**
 * The facts of a README its text does not state.
 */
function missingFacts(readme: string, facts: readonly Fact[]): string[] {
  return facts
    .filter((fact) => !fact.where(readme).includes(flat(fact.words)))
    .map((fact) => fact.subject)
}

/**
 * The README with the fact's words removed, wherever its lines break them.
 */
function without(readme: string, fact: Fact): string {
  const words = fact.words
    .split(' ')
    .map((word) => word.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`))
  return readme.replace(new RegExp(words.join(String.raw`\s+`), 'u'), '')
}

describe('AC-layer-order-strict-28: both READMEs state the option beside the layer order check', () => {
  it("AC-layer-order-strict-28: prune's README states each fact", () => {
    expect(missingFacts(pruneReadme, PRUNE_FACTS)).toEqual([])
  })

  it("AC-layer-order-strict-28: core's README states each fact", () => {
    expect(missingFacts(coreReadme, CORE_FACTS)).toEqual([])
  })

  it('AC-layer-order-strict-28: control, removing any one fact from a scratch copy reds the row', () => {
    const missed = [
      ...PRUNE_FACTS.filter(
        (fact) => missingFacts(without(pruneReadme, fact), [fact]).length === 0,
      ),
      ...CORE_FACTS.filter((fact) => missingFacts(without(coreReadme, fact), [fact]).length === 0),
    ].map((fact) => fact.subject)

    expect(missed).toEqual([])
  })
})

const UPGRADE_COST: Fact = {
  subject: "what 'error' can cost on a Next.js upgrade",
  where: pruneLayerOrder,
  words:
    'The cost comes with a Next.js upgrade: a release can change the files this check reads, and every build then stops until a release of this package reads them, with nothing to fix in your app.',
}

const WHEN_TO_CHOOSE: readonly Fact[] = [
  {
    subject: "'warn' is the default",
    where: pruneLayerOrder,
    words: "The warnings above are the default, `uncheckedLayerOrder: 'warn'`.",
  },
  {
    subject: 'a warning does not stop the build',
    where: pruneLayerOrder,
    words: 'goes on.',
  },
  {
    subject: "when to choose 'error'",
    where: pruneLayerOrder,
    words:
      "Choose `'error'` if a warning in the build log can go unread, as in CI: the build then stops on it instead of going on.",
  },
  UPGRADE_COST,
  {
    subject: 'what stays unchecked under both values',
    where: pruneLayerOrder,
    words: 'The rest of the list above stays unchecked under both.',
  },
]

/**
 * A promise that nothing ships unchecked, which the list of what the check does not check makes
 * false.
 */
const PROMISES_ALL = /\bnothing ships unchecked\b|\beverything is checked\b/iu

describe("AC-layer-order-strict-37: prune's README says when to choose 'error' and what it can cost", () => {
  it('AC-layer-order-strict-37: it states each fact, still lists what stays unchecked, and promises nothing more', () => {
    expect(missingFacts(pruneReadme, WHEN_TO_CHOOSE)).toEqual([])
    expect(listAfter(pruneReadme, 'What it does not check:')).toHaveLength(5)
    expect(pruneLayerOrder(pruneReadme)).not.toMatch(PROMISES_ALL)
  })

  it('AC-layer-order-strict-37: control: a copy without the upgrade cost, or with the promise, fails', () => {
    const costless = without(pruneReadme, UPGRADE_COST)
    const promising = pruneLayerOrder(pruneReadme).replace(
      'instead of going on.',
      () => 'instead of going on, so nothing ships unchecked.',
    )

    expect(missingFacts(costless, WHEN_TO_CHOOSE)).toEqual([UPGRADE_COST.subject])
    expect(promising).toMatch(PROMISES_ALL)
  })
})

/**
 * A sentence that promises every App Router route or page is checked, which a route whose list
 * reads as empty beside one that registers all seven layers makes false.
 */
const PROMISES_EVERY_ROUTE =
  /\bevery (?:App Router (?:page|route)|page of your App Router)\b[^.]*\bis checked\b/u

describe('AC-layer-order-strict-28: no text promises that every App Router route is checked', () => {
  it("AC-layer-order-strict-28: neither prune's README nor either changeset promises it", () => {
    const texts = [pruneLayerOrder(pruneReadme), ...changesets().map((changeset) => changeset.text)]

    expect(texts.filter((text) => PROMISES_EVERY_ROUTE.test(text))).toEqual([])
  })

  it('AC-layer-order-strict-28: control, a scratch copy that promises it is found', () => {
    const promise = 'every App Router route the build writes is checked, or the build stops: each'
    const copy = pruneLayerOrder(pruneReadme).replace('each warning above', () => promise)

    expect(PROMISES_EVERY_ROUTE.test(copy)).toBe(true)
  })
})

/**
 * Each changeset: its file name, the bump it asks for each package, and its text. `changeset
 * version` deletes the file, so once a release has consumed it, the entry it wrote in the package's
 * `CHANGELOG.md` is read instead.
 */
function changesets(): { bumps: Record<string, string>; file: string; text: string }[] {
  const changes = [
    {
      file: 'layer-order-unchecked-core.md',
      dir: CORE_DIR,
      name: '@navecss/core',
      opens: '`navePlugin()`',
    },
    {
      file: 'layer-order-unchecked-prune.md',
      dir: PACKAGE_DIR,
      name: '@navecss/prune',
      opens: '`withNave()`',
    },
  ]
  return changes.map(({ dir, file, name, opens }) => {
    const pending = path.join(CHANGESET_DIR, file)
    if (!existsSync(pending)) {
      const entry = changelogEntries(readFileSync(path.join(dir, 'CHANGELOG.md'), 'utf8')).find(
        ({ text }) => text.startsWith(`${opens} takes a new option, \`uncheckedLayerOrder\`.`),
      )
      const bump = entry?.kind.replace(' Changes', '').toLowerCase() ?? 'none'
      return { file, bumps: { [name]: bump }, text: flat(entry?.text ?? '') }
    }
    const raw = readFileSync(pending, 'utf8')
    const front = /^---\n([\s\S]*?)\n---\n/u.exec(raw)?.[1] ?? ''
    const bumps = Object.fromEntries(
      front
        .split('\n')
        .map((line) => /^(['"])(.+)\1:\s*(\w+)$/u.exec(line))
        .filter((match) => match !== null)
        .map((match) => [match[2]!, match[3]!]),
    )
    return { file, bumps, text: flat(raw.replace(/^---[\s\S]*?\n---\n/u, '')) }
  })
}

describe('AC-layer-order-strict-29: two minor changesets, one per package', () => {
  it('AC-layer-order-strict-29: core minor names the Vite option; prune minor names the withNave() option', () => {
    const [core, prune] = changesets()

    expect(core!.bumps).toEqual({ '@navecss/core': 'minor' })
    expect(core!.text).toContain('`navePlugin()` takes a new option, `uncheckedLayerOrder`.')
    expect(prune!.bumps).toEqual({ '@navecss/prune': 'minor' })
    expect(prune!.text).toContain('`withNave()` takes a new option, `uncheckedLayerOrder`.')
  })

  it('AC-layer-order-strict-29: each says the default changes nothing and the two upgrade together, and neither names a breaking change', () => {
    const texts = changesets().map((changeset) => changeset.text)
    for (const text of texts) {
      expect(text).toContain("The default, `'warn'`, changes nothing")
      expect(text).toContain('upgrade the two together.')
      expect(text).not.toMatch(/breaking/iu)
    }
  })

  it("AC-layer-order-strict-29: prune's peer on @navecss/core stays workspace:^", () => {
    const manifest = JSON.parse(readFileSync(path.join(PACKAGE_DIR, 'package.json'), 'utf8')) as {
      peerDependencies: Record<string, string>
    }

    expect(manifest.peerDependencies['@navecss/core']).toBe('workspace:^')
  })
})

/**
 * The `- ` items of the list that follows a line, up to the first line that is neither an item
 * nor its continuation.
 */
function listAfter(readme: string, opening: string): string[] {
  const lines = readme.split('\n')
  const start = lines.findIndex((line) => line.startsWith(opening))
  const following = lines.slice(start + 2)
  const items: string[] = []
  for (const line of following) {
    if (line.startsWith('- ')) items.push(line)
    else if (!line.startsWith('  ')) break
  }
  return items
}

const occurrences = (text: string, words: string): number => text.split(words).length - 1

describe('AC-layer-order-strict-33: the README additions move no literal an existing test pins', () => {
  it("AC-layer-order-strict-33: prune's list of what the check does not check reads five items", () => {
    expect(listAfter(pruneReadme, 'What it does not check:')).toHaveLength(5)
  })

  it("AC-layer-order-strict-33: core's Vite section still names three unchecked things, in one sentence", () => {
    const vite = coreViteLayerOrder(coreReadme)

    expect(occurrences(vite, 'are not checked:')).toBe(1)
    expect(vite).toContain('Three things are not checked:')
  })

  it("AC-layer-order-strict-33: core's Setup holds each pinned sentence exactly once", () => {
    expect(
      occurrences(
        flat(coreReadme),
        'Two builds check the order and fail on a page that breaks it: ',
      ),
    ).toBe(1)
    expect(occurrences(flat(coreReadme), 'Nothing else checks it.')).toBe(1)
  })

  it("AC-layer-order-strict-33: prune's top-level titles are unchanged, and Options gains one row", () => {
    const titles = headingsOf(pruneReadme)
      .filter((heading) => heading.level === 2)
      .map((heading) => heading.title)
    const names = pruneOptions(pruneReadme)
      .matchAll(/\| `(\w+)` +\|/gu)
      .map((match) => match[1]!)
      .toArray()

    expect(titles).toEqual([
      'Installation',
      'Requirements',
      'Setup',
      'Which atoms the build ships',
      'Options',
      'Migrating from @navecss/core/postcss',
    ])
    expect(names).toEqual([
      'keep',
      'keepFor',
      'cxModules',
      'extend',
      'onUnknown',
      'uncheckedLayerOrder',
    ])
  })

  it('AC-layer-order-strict-33: every anchor the additions use resolves in the README it points into', () => {
    const coreSlugs = new Set(headingsOf(coreReadme).map((heading) => slugOf(heading.title)))
    const pruneSlugs = new Set(headingsOf(pruneReadme).map((heading) => slugOf(heading.title)))

    expect(brokenAnchors(pruneReadme)).toEqual([])
    expect(brokenAnchors(coreReadme)).toEqual([])
    expect(
      ['layer-order', 'order-inside-a-rule', 'astro'].filter((slug) => !coreSlugs.has(slug)),
    ).toEqual([])
    expect(pruneSlugs.has('layer-order')).toBe(true)
    expect(coreReadme).toContain(
      'https://github.com/navecss/navecss/tree/main/packages/prune#layer-order',
    )
  })
})

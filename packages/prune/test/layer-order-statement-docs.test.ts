/**
 * AC-layer-order-statement-09 and -10: what the two READMEs, ADR 0003 and the changesets say of the
 * order statement Nave's PostCSS plugins write. Each fact has a control: a scratch copy without it
 * is reported by name.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Changeset } from './helpers/layer-order-changeset.ts'
import type { Fact } from './helpers/layer-order-placed-docs.ts'

import { shippedChangesetProse } from '../../core/test/helpers/released-changeset.ts'
import { changesetOf } from './helpers/layer-order-changeset.ts'
import { flat, missingFacts, without } from './helpers/layer-order-placed-docs.ts'
import { STATEMENT } from './helpers/layer-order-placed.ts'
import {
  fencesOf,
  headingsOf,
  PACKAGE_DIR,
  readmeOf,
  REPO_ROOT,
  sectionOf,
} from './support/readme.ts'

const CORE_DIR = path.join(REPO_ROOT, 'packages/core')

/**
 * The text under a heading of a README, on one line. Empty when there is no such heading.
 */
function section(directory: string, title: string): string {
  const readme = readmeOf(directory)
  return flat(sectionOf(readme, headingsOf(readme), title))
}

const WRITTEN: readonly Fact[] = [
  {
    subject: 'the plugin adds the statement to a stylesheet that declares one of the layers',
    words:
      "The plugin also writes Nave's order statement, the one `@navecss/core/layers` holds, into each stylesheet that declares one of Nave's layers.",
  },
  {
    subject: 'which stylesheets: an @layer rule that names one, a parent or a layer inside one',
    words:
      'One with an `@layer` rule that names one of the seven layers, the bare `tokens` or `components`, or a layer inside one of these',
  },
  { subject: 'every other stylesheet gets none', words: 'Every other stylesheet gets none.' },
  {
    subject: 'where it goes',
    words: 'Just before the first such rule, or before the outermost rule around it.',
  },
  {
    subject: 'a list’s own names keep their places',
    words:
      "**If that rule is a list with no rule around it,** your own top-level layers in it keep their place among Nave's.",
  },
  {
    subject: 'a layer first named inside the outer rule comes after Nave’s',
    words: "One first named inside that outermost rule comes after Nave's, in a list too",
  },
  {
    subject: 'a list of all seven in order leaves the stylesheet alone',
    words: "A list that by itself puts all seven in Nave's order gets nothing",
  },
  {
    subject: 'how to keep an order of your own',
    words:
      "To put a layer of your own between Nave's, write that whole list yourself, in a stylesheet that holds nothing else, and import it before everything",
  },
  {
    subject: 'exception: a layer entered through @import alone',
    words: "- **`@import './x.css' layer(overrides);`** does not count as declaring the layer",
  },
  {
    subject: 'exception: another site’s stylesheet',
    words:
      "- **An `@import` of another site's stylesheet** can bring layers in ahead of the statement.",
  },
  {
    subject: 'exception: layers a plugin listed later writes',
    words: '- **Layers another PostCSS plugin writes** count only if that plugin runs first',
  },
  {
    subject: 'the stylesheets no Nave PostCSS plugin processes',
    words:
      '- **A stylesheet this plugin does not process** gets no statement: a file in `public/`, for one, and all your CSS under the Vite plugin, the Lightning CSS adapter or `navecss-core expand`.',
  },
  {
    subject: 'a consumer’s own layer can still depend on load order',
    words: "Nave's order holds and the place of `vendor` can change.",
  },
]

const ON_NEXT: readonly Fact[] = [
  {
    subject: 'a page that fails on the server loads stylesheets in no fixed order since 16.3.0',
    words: 'Since Next.js 16.3.0 it adds them in no fixed order',
  },
  {
    subject: 'the plugin keeps the order there',
    words: "Nave's PostCSS plugin keeps the order there",
  },
  {
    subject: 'the order is the reader’s only where no Nave plugin is listed',
    words:
      'If your PostCSS config lists no Nave plugin, because you use only `cx()` or the tokens, your own stylesheets need the order from you.',
  },
]

const PLUGIN_ORDER: readonly Fact[] = [
  {
    subject: 'after a plugin that writes layers',
    words: 'Put `navePlugin()` after a plugin that writes `@layer` rules, so that it can read them',
  },
  {
    subject: 'before Tailwind CSS 4’s, whose setup has a section of its own',
    words:
      "and before Tailwind CSS 4's `@tailwindcss/postcss`: see [Tailwind CSS 4](#tailwind-css-4).",
  },
]

const TAILWIND: readonly Fact[] = [
  {
    subject: 'Tailwind’s stylesheet opens with the whole order',
    words: 'Open the stylesheet that imports Tailwind with the whole layer order:',
  },
  {
    subject: 'the whole order',
    words:
      "@layer theme, base, tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, utilities, overrides; @import 'tailwindcss';",
  },
  {
    subject: 'it comes first',
    words: 'Import it first in your root layout, ahead of every other stylesheet',
  },
  {
    subject: '@nave in a file that stylesheet imports is removed',
    words:
      "**A file that Tailwind's stylesheet `@import`s.** Tailwind reads the file itself and removes each `@nave` in it",
  },
]

const IN_PRUNE: readonly Fact[] = [
  {
    subject: 'the plugin adds the statement, where, and to which stylesheets',
    words:
      "The plugin also writes Nave's order statement into each stylesheet with an `@layer` rule that names one of Nave's layers, just before the first such rule",
  },
  {
    subject: 'a list’s own names keep their places',
    words:
      "If that rule is a list with no rule around it, your own top-level layers in it keep their places among Nave's.",
  },
  {
    subject: 'a layer first named inside the outer rule comes after Nave’s',
    words:
      "A layer of your own first named inside that outermost rule, such as an `@media`, comes after Nave's, in a list too: to keep it ahead, declare it above that rule.",
  },
  {
    subject: 'a list of all seven in order leaves the stylesheet alone',
    words: "A list that by itself puts all seven of Nave's layers in order is left as it is.",
  },
  {
    subject: 'how to keep an order of your own',
    words:
      'To keep an order of your own, write such a list in a stylesheet that holds nothing else, and import that before everything',
  },
  {
    subject: 'exception: an @import alone',
    words: 'since an `@import` alone gets no statement;',
  },
  {
    subject: 'exception: another site’s stylesheet',
    words: "another site's stylesheet that you `@import`;",
  },
  {
    subject: 'exception: layers a plugin listed later writes',
    words: 'layers that a PostCSS plugin listed after this one writes;',
  },
  {
    subject: 'the stylesheets the plugin does not process',
    words: 'and a stylesheet this plugin does not process, such as a file in `public/`.',
  },
  {
    subject: 'a consumer’s own layers can still depend on load order',
    words: 'The place of your own layers can still depend on which stylesheet loads first.',
  },
  {
    subject: 'Tailwind CSS 4: its stylesheet opens with the whole order, and the section on it',
    words:
      "With Tailwind CSS 4, open Tailwind's stylesheet with the whole order: [Tailwind CSS 4](#tailwind-css-4).",
  },
]

const SETUP: readonly Fact[] = [
  {
    subject: 'the recipe stays: the layers first',
    words:
      'Keep `@navecss/core/layers` first all the same, because the plugins do not reach every stylesheet.',
  },
]

/**
 * Each text with the facts it must state.
 */
const DOCUMENTS: readonly (readonly [string, string, readonly Fact[]])[] = [
  ['core, Setup', section(CORE_DIR, 'Setup'), SETUP],
  ['core, the statement', section(CORE_DIR, 'The order statement it writes'), WRITTEN],
  ['core, Next.js', section(CORE_DIR, 'Layer order on Next.js'), ON_NEXT],
  ['core, Plugin order', section(CORE_DIR, 'Plugin order'), PLUGIN_ORDER],
  ['core, Tailwind CSS 4', section(CORE_DIR, 'Tailwind CSS 4'), TAILWIND],
  ['prune, Setup', section(PACKAGE_DIR, 'Setup'), IN_PRUNE],
]

/**
 * The sentences of a README, fenced code aside, that use a verb of writing a thing oneself and name
 * the statement or what stands in for it.
 */
function askedByHand(readme: string): string[] {
  return readme
    .replaceAll(/^ *```[\s\S]*?^ *```$/gmu, '')
    .split(/\n(?=\s*\n|\s*[-|#]|\d+\. )/u)
    .flatMap((block) => flat(block).split(/(?<=[.:;?!]\*{0,2}) /u))
    .map((words) => words.trim())
    .filter(
      (words) =>
        /\b(?:add|open|opening|put|write|writing)\b/iu.test(words) &&
        /\bstatement\b|\bwhole (?:list|(?:layer )?order)\b|\ba plain one\b|@navecss\/core\/layers\b/iu.test(
          words,
        ),
    )
}

/**
 * Every such sentence core's README may hold. A new or reworded one is read against the plugin
 * before it is listed here: the statement is asked of the reader only where no Nave plugin writes it.
 */
const BY_HAND: readonly string[] = [
  "Nave's PostCSS plugins, this package's and `@navecss/prune`'s, also write the statement into each stylesheet that declares one of Nave's layers, so the order holds even where one of those loads first:",
  'Vite and Next.js can move it above the order statement, whatever line you write it on.',
  'Writing the order statement above the `@import` does not help either:',
  'Do not put the order statement in an inline `<style>` on the App Router, nor in a React `<style>` with `precedence`.',
  "Open each one that declares a layer with `@import url('@navecss/core/layers');`, CSS Modules included:",
  'A plain stylesheet that does can still lose it, so open a plain one with the order statement itself, as the Pages Router example below writes it.',
  "Components copied from `@navecss/base-ui`'s registry already open with the statement.",
  'On the Pages Router, put the statement in an inline `<style>`, first in the `<Head>` of `pages/_document`.',
  "If the page links a stylesheet in its own HTML ahead of that entry, put Nave's order statement in a `<style>` first in its `<head>` instead.",
  "Put Nave's order statement first in the `<head>` of every layout, as an inline style, ahead of anything that can bring a style, `<ClientRouter />` included:",
  'Declare it above the outermost rule, or write the whole order as shown below.',
  "To put a layer of your own between Nave's, write that whole list yourself, in a stylesheet that holds nothing else, and import it before everything, `@navecss/core/layers` included:",
  'Open the stylesheet that imports Tailwind with the whole layer order:',
]

describe('AC-layer-order-statement-09: the documents say what the plugin adds and what is left to the reader', () => {
  it.each(DOCUMENTS)('AC-layer-order-statement-09: %s states each fact', (_name, text, facts) => {
    expect(missingFacts(text, facts)).toEqual([])
  })

  it('AC-layer-order-statement-09: on the App Router, writing the statement by hand is asked only where no Nave plugin is listed, and the Pages Router keeps its inline style', () => {
    const next = section(CORE_DIR, 'Layer order on Next.js')
    const limit = next.indexOf('If your PostCSS config lists no Nave plugin')
    const asked = next.matchAll(/open (?:each one|a plain one)[^.]*/giu).toArray()

    expect(limit).toBeGreaterThan(-1)
    expect(asked).toHaveLength(2)
    for (const { 0: words, index } of asked) expect(index, words).toBeGreaterThan(limit)
    expect(next).toContain('pages/_document')
    expect(next).toContain('<style>')
  })

  it('AC-layer-order-statement-09: every sentence of core’s README that speaks of writing the statement by hand, or opening a stylesheet with it, is a known one', () => {
    const asked = askedByHand(readmeOf(CORE_DIR))

    expect(new Set(asked)).toEqual(new Set(BY_HAND))
    expect(asked).toHaveLength(BY_HAND.length)
  })

  it.each([
    'On the App Router, write the order statement by hand at the top of every stylesheet, processed or not.',
    'Open every stylesheet of yours with `@import "@navecss/core/layers";`.',
  ])(
    'AC-layer-order-statement-09: control, a sentence that asks it of every stylesheet is reported: %s',
    (asked) => {
      expect(askedByHand(`${readmeOf(CORE_DIR)}\n\n${asked}\n`)).toContain(asked)
      expect(BY_HAND).not.toContain(asked)
    },
  )

  it('AC-layer-order-statement-09: each example of CONSUMER-ATOMS.md that opens with @layer shows the statement', () => {
    const guide = readFileSync(path.join(CORE_DIR, 'CONSUMER-ATOMS.md'), 'utf8')
    const layered = guide
      .split('\nCompiles to:\n')
      .slice(1)
      .map((rest) => fencesOf(rest)[0]!.body)
      .filter((body) => body.includes('@layer'))

    expect(layered).toHaveLength(2)
    for (const body of layered) expect(body.startsWith(`${STATEMENT}\n@layer `), body).toBe(true)
  })

  it('AC-layer-order-statement-09: control, a copy without any one fact is reported by name', () => {
    for (const [, text, facts] of DOCUMENTS)
      for (const fact of facts)
        expect(missingFacts(without(text, fact), facts), fact.subject).toEqual([fact.subject])
  })
})

const ADR_FACTS: readonly Fact[] = [
  {
    subject: 'the refusal is reversed',
    words: 'the refusal to prepend the statement, in the correction of 2026-12-19, is reversed.',
  },
  {
    subject: 'the two plugins write it',
    words:
      "Nave's two PostCSS plugins, `@navecss/core/postcss` and `@navecss/prune/postcss`, now write the order statement into each stylesheet with an `@layer` rule that registers one of the seven names",
  },
  {
    subject: 'why: a page that fails on the server',
    words:
      'Next.js serves no stylesheet links and the browser adds the stylesheets itself. On 16.2.0 and 16.2.12 it kept their order: 0 inversions in 96 loads of each. On 16.3.0, 16.4.0, 16.5.3 and 16.6.0-canary.31 it did not',
  },
  {
    subject: 'what the earlier correction said is false on such a page, with the version',
    words:
      'is false on such a page for a plain stylesheet that opens with the `@import`: 21 of 384 loads were inverted on 16.5.1.',
  },
  {
    subject: 'an inline statement and an insertion in the browser stay refused',
    words:
      'An inline statement from `withNave()` and an insertion made in the browser stay refused',
  },
]

/**
 * The changeset of each package, by the package's name.
 */
const changesets = (): readonly [string, Changeset][] => [
  [
    '@navecss/core',
    changesetOf(shippedChangesetProse, {
      pending: '.changeset/layer-order-statement-core.md',
      directory: CORE_DIR,
      name: '@navecss/core',
      opens: "The PostCSS plugin, `@navecss/core/postcss`, now writes Nave's layer order statement",
    }),
  ],
  [
    '@navecss/prune',
    changesetOf(shippedChangesetProse, {
      pending: '.changeset/layer-order-statement-prune.md',
      directory: PACKAGE_DIR,
      name: '@navecss/prune',
      opens: "`@navecss/prune/postcss` now writes Nave's layer order statement",
    }),
  ],
]

describe('AC-layer-order-statement-10: ADR 0003 gains a dated correction and both packages a changeset', () => {
  const adr = readFileSync(
    path.join(REPO_ROOT, 'docs/04-adr/0003-layer-cascade-contract.md'),
    'utf8',
  )
  const corrections = adr
    .split(/\n(?=- |## )/u)
    .filter((block) => block.startsWith('- **Correction ('))
  // Found by what it says, so that a later correction of the ADR does not take its place.
  const at = corrections.findIndex((each) =>
    flat(each).includes('the refusal to prepend the statement'),
  )
  const written = corrections[at] ?? ''

  it('AC-layer-order-statement-10: the correction that reverses the refusal is dated after the one before it and states each fact', () => {
    const dates = corrections.map((each) => /\((\d{4}-\d{2}-\d{2})\)/u.exec(each)?.[1])

    expect(at).toBeGreaterThan(0)
    expect(dates[at]! > dates[at - 1]!).toBe(true)
    expect(missingFacts(written, ADR_FACTS)).toEqual([])
  })

  it('AC-layer-order-statement-10: control, a correction without any one fact is reported by name', () => {
    for (const fact of ADR_FACTS)
      expect(missingFacts(without(written, fact), ADR_FACTS)).toEqual([fact.subject])
  })

  it('AC-layer-order-statement-10: each package gets a minor that says what is added and to which stylesheets', () => {
    for (const [name, { bumps, text }] of changesets()) {
      expect(bumps).toEqual({ [name]: 'minor' })
      expect(text).toContain("into each stylesheet that declares one of Nave's layers")
    }
  })
})

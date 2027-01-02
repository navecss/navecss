/**
 * What this package's README says of the layer order check `next build` runs: the check and what it
 * counts, the reasons it warns, the residual, what it does not check (AC-layer-order-guard-23 and
 * -24), the paragraph that names both checks the hook runs, and where the printed texts point
 * (AC-layer-order-guard-32). Read at test time, by the heading a fact sits under and the nouns it
 * names, never by a whole sentence's bytes. Each fact has a control: a scratch copy without it that
 * the same check reports by name.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  nextExternalImport,
  nextInversion,
  nextMissingFile,
  nextOtherEntry,
  nextSomeLayers,
  nextUnreadableManifest,
  nextUnreadableVersion,
} from '../src/layer-order-texts.ts'
import {
  headingsOf,
  PACKAGE_DIR,
  readmeOf,
  REPO_ROOT,
  sectionOf,
  slugOf,
} from './support/readme.ts'

const CORE_DIR = path.join(REPO_ROOT, 'packages/core')
const HEADING = 'Layer order'

/**
 * A pattern that matches `literal` wherever its spaces fall at a line break or a run of spaces.
 */
function loose(literal: string): RegExp {
  const escaped = literal.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`)
  return new RegExp(escaped.replaceAll(/\s+/g, String.raw`\s+`))
}

/**
 * `text` without the one place `literal` sits. Throws when it is not there, so a control that
 * changes nothing fails instead of passing as the unchanged document does.
 */
function without(text: string, literal: string): string {
  const pattern = loose(literal)
  if (!pattern.test(text)) throw new Error(`"${literal}" is not in the text`)
  return text.replace(pattern, '')
}

/**
 * The `### Layer order` section of a README.
 */
const layerOrderOf = (readme: string): string => sectionOf(readme, headingsOf(readme), HEADING)

/**
 * The blocks of `section`: each paragraph and each list item, whitespace folded, lower case.
 */
function blocksOf(section: string): string[] {
  return section
    .split(/\n\s*\n|\n(?=- )/)
    .map((block) => block.replaceAll(/\s+/g, ' ').trim().toLowerCase())
    .filter((block) => block !== '')
}

/**
 * The sentences of `section`, whitespace folded, lower case, split where a sentence ends.
 */
const sentencesOf = (section: string): string[] =>
  section
    .replaceAll(/\s+/g, ' ')
    .toLowerCase()
    .split(/(?<=[.!?])\s+(?=[`a-z<[])/)
    .map((sentence) => sentence.trim())

const hasBlock = (section: string, ...nouns: string[]): boolean =>
  blocksOf(section).some((block) => nouns.every((noun) => block.includes(noun)))

interface Fact {
  readonly name: string
  readonly isPresent: (section: string) => boolean
  /**
   * What a scratch copy drops to lose this fact and no other.
   */
  readonly drop: string
}

const problemsOf = (facts: readonly Fact[], section: string): string[] =>
  facts.filter((fact) => !fact.isPresent(section)).map((fact) => fact.name)

/**
 * The exclusions of the README's "What it does not check" list, and the residual (the Next.js
 * half of AC-layer-order-guard-23: five exclusions, each with its reason, and the residual).
 */
const EXCLUSION_FACTS: readonly Fact[] = [
  {
    name: 'the Pages Router, with the reason: its inline statement is not seen',
    isPresent: (section) =>
      hasBlock(
        section,
        'the pages router',
        '`pages/_document`',
        'does not see',
        'whose order is right',
      ),
    drop: '- The Pages Router. Its recipe is an inline statement in `pages/_document`, which the build does\n  not see, so a check would stop a build whose order is right.\n',
  },
  {
    name: 'a page that fails on the server, with the reason',
    isPresent: (section) =>
      hasBlock(
        section,
        'a page that fails on the server, `global-error`',
        'judges pages whose stylesheets next.js links',
        'next.js links none, and since 16.3.0',
      ),
    drop: '- A page that fails on the server, `global-error` and `global-not-found`. The check judges pages\n  whose stylesheets Next.js links. ',
  },
  {
    name: '`global-error`, with the reason',
    isPresent: (section) =>
      hasBlock(section, '`global-error`', 'documents of their own, without the root layout'),
    drop: '`global-error` and\n  `global-not-found` are documents of their own, without the root layout.',
  },
  {
    name: '`global-not-found`, with the reason',
    isPresent: (section) =>
      hasBlock(section, '`global-not-found`', 'documents of their own, without the root layout'),
    drop: '`global-error` and\n  `global-not-found` are documents of their own, without the root layout.',
  },
  {
    name: 'client-side navigation, with the reason',
    isPresent: (section) =>
      hasBlock(section, 'client-side navigation', 'after it loads', 'was not measured'),
    drop: 'client-side navigation or through ',
  },
  {
    name: '`next/dynamic`, with the reason',
    isPresent: (section) =>
      hasBlock(section, '`next/dynamic`', 'after it loads', 'was not measured'),
    drop: ' or through `next/dynamic`',
  },
  {
    name: '`experimental.inlineCss`: the check does not run and prints nothing, with the reason',
    isPresent: (section) =>
      hasBlock(
        section,
        '`experimental.inlinecss`',
        'the check does not run and prints nothing',
        'built for the stylesheets next.js links',
        'marks experimental',
        'instead of linking them',
      ),
    drop: '- `experimental.inlineCss`. With it set, the check does not run and prints nothing: the check is\n  built for the stylesheets Next.js links, and with this option, which Next.js marks experimental,\n  Next.js writes their CSS into the page inside `<style>` instead of linking them.\n',
  },
  {
    name: '`next dev`, with the reason',
    isPresent: (section) => hasBlock(section, '`next dev`', 'no build hook'),
    drop: '- `next dev`, where there is no build hook.\n',
  },
]

/**
 * What the paragraphs before the list say of the check itself.
 */
const CHECK_FACTS: readonly Fact[] = [
  {
    name: 'the rule: the order statement first, the layers import first in the root layout, an inline <style> does not work',
    isPresent: (section) =>
      hasBlock(
        section,
        'first `@layer` declaration a page sees',
        '`@navecss/core/layers`',
        'first import of your root layout',
      ) && hasBlock(section, 'an inline `<style>` does not work there'),
    drop: 'An inline `<style>` does not work there.',
  },
  {
    name: 'another site’s stylesheet goes in a <link> in the root layout, never an @import',
    isPresent: (section) =>
      hasBlock(
        section,
        "another site, such as a font provider's",
        '`<link>` in the root',
        'never with an `@import`',
      ),
    drop: "Load a stylesheet from another site, such as a font provider's, with a `<link>` in the root\nlayout, never with an `@import` in your CSS: Next.js can move that `@import` above Nave's layers.",
  },
  {
    name: 'the one full recipe is core’s, by link',
    isPresent: (section) => section.includes('packages/core#layer-order-on-nextjs'),
    drop: '[Layer order on Next.js](https://github.com/navecss/navecss/tree/main/packages/core#layer-order-on-nextjs)',
  },
  {
    name: 'next build checks each App Router route: the layouts first, then the page, and stops naming the route, the stylesheet and the layer',
    isPresent: (section) =>
      hasBlock(
        section,
        '`next build` checks the order',
        'each app router route',
        "the root layout's, then each nested layout's, then the page's",
        'the build stops, naming the route, the stylesheet and the layer',
      ),
    drop: "If one of them registers a layer of Nave's before Nave's layers are registered,\nthe build stops, naming the route, the stylesheet and the layer.",
  },
  {
    name: 'a layer of your own ahead of Nave’s is allowed',
    isPresent: (section) =>
      hasBlock(section, "a layer of your own registered ahead of nave's is allowed"),
    drop: "A layer of your own registered\nahead of Nave's is allowed.",
  },
  {
    name: 'a conditional @layer counts',
    isPresent: (section) =>
      sentencesOf(section).some(
        (sentence) =>
          sentence.includes('`@media`') &&
          sentence.includes('`@supports`') &&
          sentence.includes('counts') &&
          sentence.includes('whenever the condition holds'),
      ),
    drop: 'A `@layer` inside `@media` or `@supports` counts, because the browser\nregisters it whenever the condition holds.',
  },
  {
    name: 'the build stops only on what it could read whole, from files Next.js writes for its own use',
    isPresent: (section) =>
      hasBlock(
        section,
        'files it writes for its own use',
        'not in a documented api',
        'stops only on what it could read whole',
      ),
    drop: "Next.js lists a route's stylesheets in files it writes for its own use, not in a documented API,\nso the build stops only on what it could read whole: ",
  },
  {
    name: 'a route read whole whose layers keep the order passes and prints nothing',
    isPresent: (section) =>
      hasBlock(
        section,
        "a route read whole whose layers keep nave's order passes, and nothing is printed",
      ),
    drop: "A route read whole whose layers keep Nave's order passes, and nothing is printed. ",
  },
  {
    name: 'a route whose stylesheets all exist, import nothing from another site and register none of Nave’s layers, or only the two token layers from its layouts or page, passes and prints nothing',
    isPresent: (section) =>
      hasBlock(
        section,
        'route whose stylesheets all exist, import nothing from another site and register none of',
        'uses no nave css: it passes, and nothing is printed',
        'meet the same terms and register only the two token layers, from its layouts or its page',
      ),
    drop: "A\nroute whose stylesheets all exist, import nothing from another site and register none of Nave's\nlayers, one with no stylesheet included, uses no Nave CSS: it passes, and nothing is printed. So\ndoes a route whose stylesheets meet the same terms and register only the two token layers, from its\nlayouts or its page. ",
  },
  {
    name: 'any other route warns, one warning per reason that lists the routes',
    isPresent: (section) =>
      hasBlock(section, 'warns, in one warning', 'per reason that lists the routes', 'goes on'),
    drop: 'For any other route the build warns, in one warning\nper reason that lists the routes, and goes on. ',
  },
  {
    name: 'the reason: a stylesheet that registers a layer of Nave’s, in a template, a boundary, a slot or any other entry, whose place the build cannot read',
    isPresent: (section) =>
      hasBlock(
        section,
        "a stylesheet that registers one of nave's layers",
        '`template`',
        '`loading`',
        '`error`',
        '`not-found`',
        'parallel-route slot',
        'neither a layout nor the page',
        'after the layouts above that entry, and the build cannot read where',
      ),
    drop: 'Next.js links that stylesheet\n  after the layouts above that entry, and the build cannot read where. ',
  },
  {
    name: 'the two cases in which that stylesheet is ignored',
    isPresent: (section) =>
      hasBlock(
        section,
        'it is ignored if those layouts register all seven first, outside any condition',
        "so is one that opens with `@import url('@navecss/core/layers');`",
        'if the layouts and the page also register all seven first, or none',
      ),
    drop: 'It is ignored if those\n  layouts register all seven first, outside any condition. ',
  },
  {
    name: 'the fix, and its second half for an entry above the root layout',
    isPresent: (section) =>
      hasBlock(
        section,
        'the warning names the entry, and this clears it: make `@navecss/core/layers` the first import of the root layout',
        'does not reach an entry above the root layout',
        'open its stylesheet with that `@import` too',
      ),
    drop: 'That import does not reach an entry above the root layout, as\n  `app/template` is above `app/(shop)/layout`: open its stylesheet with that `@import` too.',
  },
  {
    name: 'which entries can keep an inversion a warning, and which never do',
    isPresent: (section) =>
      hasBlock(
        section,
        'an inversion in a layout or the page stops the build, unless',
        'may come ahead of it: that route gets the warning',
        'outside a slot never prevents the stop',
        'an ordinary page load does not link its stylesheet',
      ),
    drop: 'An `error`, `forbidden`, `global-error`,\n`not-found` or `unauthorized` file outside a slot never prevents the stop, because an ordinary page\nload does not link its stylesheet.',
  },
  {
    name: 'the reason: an @import of another site’s stylesheet ahead of Nave’s layers, with the <link> fix',
    isPresent: (section) =>
      hasBlock(
        section,
        "an `@import` of another site's stylesheet ahead of nave's layers",
        'cannot read which layers that stylesheet declares',
        '`<link>` in the root',
      ),
    drop: "- An `@import` of another site's stylesheet ahead of Nave's layers, because the build cannot read\n  which layers that stylesheet declares. ",
  },
  {
    name: 'a route that uses no Nave CSS and imports another site’s stylesheet is named under that reason',
    isPresent: (section) =>
      hasBlock(
        section,
        'a route that uses no nave css and imports one this way is named too',
        'cannot tell that it registers none',
      ),
    drop: 'A route that uses no Nave CSS and imports one this way is\n  named too, since the build cannot tell that it registers none. ',
  },
  {
    name: 'a file in which Next.js lists pages’ stylesheets from which the build reads no route: none of its routes is checked whatever CSS they use, one warning names each file and asks for a report with the Next.js version',
    isPresent: (section) =>
      hasBlock(
        section,
        "can read no route from one of the files in which next.js lists app router pages' stylesheets",
        'checks none of the routes in that file, whatever css they use',
        'warns once, naming each such file',
        'report it with your next.js version',
      ),
    drop: "If the build can read no route from one of the files in which Next.js lists App Router pages'\nstylesheets, it checks none of the routes in that file, whatever CSS they use, and warns once,\nnaming each such file and asking you to report it with your Next.js version.",
  },
  {
    name: 'if no App Router route registers all seven while the build holds Nave’s atoms, it warns once',
    isPresent: (section) =>
      hasBlock(section, 'no app router route registers all seven', 'warns once'),
    drop: "If no App Router route registers all seven while the build's CSS holds Nave's atoms, it warns once.\n",
  },
  {
    name: 'it prints nothing when only the Pages Router loads Nave’s CSS and the App Router’s stylesheets were all read',
    isPresent: (section) =>
      hasBlock(
        section,
        "prints nothing when only the pages router loads nave's css",
        "read every stylesheet your app router loads and none of them registers one of nave's layers",
      ),
    drop: "It prints nothing when only the Pages Router loads Nave's CSS, if this package read every stylesheet\nyour App Router loads and none of them registers one of Nave's layers: there is then no order to\ncheck. ",
  },
  {
    name: 'the warning stays where they were not, and where core comes only through next/dynamic: expected when only the Pages Router loads Nave’s CSS, otherwise the order could not be read for this version',
    isPresent: (section) =>
      hasBlock(
        section,
        'the warning then stays',
        'only through `next/dynamic`',
        "if only the pages router loads nave's css",
        'there is nothing to report',
        'otherwise the order could not be read for this version of next.js',
      ),
    drop: "The warning then stays. It stays too when your\nApp Router loads Nave's CSS only through `next/dynamic`. If only the Pages Router loads Nave's CSS,\nor your App Router loads it only that way, there is nothing to report; otherwise the order could not\nbe read for this version of Next.js. ",
  },
  {
    name: 'a build with no App Router page of its own prints nothing',
    isPresent: (section) =>
      hasBlock(section, 'a build with no app router page of its own prints nothing'),
    drop: 'A build with no App Router page of its own prints nothing, even\nwhen its App Router holds route handlers.',
  },
  {
    name: 'a measured-on sentence for Next.js, Turbopack and webpack',
    // The versions are provisional and read from the text, never pinned here.
    isPresent: (section) =>
      /this was measured on next\.js \d+\.\d+\.\d+(?: and \d+\.\d+\.\d+)*, on turbopack and on webpack/.test(
        section.replaceAll(/\s+/g, ' ').toLowerCase(),
      ),
    drop: 'This was measured on Next.js 16.2.0 and 16.5.1, on Turbopack and on webpack.',
  },
]

const readme = readmeOf(PACKAGE_DIR)
const section = layerOrderOf(readme)

describe('AC-layer-order-guard-23 (prune README): the check, what it counts and its reasons', () => {
  it('has a ### Layer order section at the end of Setup, before the atoms', () => {
    const headings = headingsOf(readme)
    const at = headings.findIndex((heading) => heading.title === HEADING)

    expect(headings[at]?.level).toBe(3)
    expect(at).toBeGreaterThan(0)
    expect(headings[at + 1]?.title).toBe('Which atoms the build ships')
  })

  it('says everything the check owes', () => {
    expect(problemsOf(CHECK_FACTS, section)).toEqual([])
  })

  it.each(CHECK_FACTS.map((fact) => [fact.name, fact] as const))(
    'control: a section without "%s" reds the row',
    (name, fact) => {
      const copy = layerOrderOf(without(readme, fact.drop))

      expect(problemsOf(CHECK_FACTS, copy)).toContain(name)
    },
  )
})

/**
 * The sentence index of the one that says a conditional `@layer` counts.
 */
function residualProblems(text: string): string[] {
  const sentences = sentencesOf(text)
  const counts = sentences.findIndex(
    (sentence) =>
      sentence.includes('inside `@media` or `@supports`') && sentence.includes('counts'),
  )
  const residual = counts === -1 ? '' : (sentences[counts + 1] ?? '')
  const checks: Readonly<Record<string, boolean>> = {
    'the conditional @layer that counts': counts !== -1,
    'the residual, right after it': [
      'cannot know which conditions hold where the page is viewed',
      'condition is false',
      'order holds in the browser',
    ].every((fact) => residual.includes(fact)),
    'the fix clears the residual too': (sentences[counts + 2] ?? '').includes('clears that too'),
  }
  return Object.entries(checks)
    .filter(([, isPresent]) => !isPresent)
    .map(([name]) => name)
}

describe('AC-layer-order-guard-23 (prune README): the exclusions and the residual', () => {
  it('the residual sits right after the sentence that says a conditional @layer counts, and the fix clears it', () => {
    expect(residualProblems(section)).toEqual([])
  })

  it('control: a section without the residual sentence reds the row', () => {
    const copy = layerOrderOf(
      without(
        readme,
        'The build cannot know which conditions hold where the\npage is viewed, so it counts such a layer even when its condition is false there, and can stop a\nbuild whose order holds in the browser.',
      ),
    )

    expect(residualProblems(copy)).toContain('the residual, right after it')
  })

  it('control: a residual moved away from the counting sentence reds the row', () => {
    const moved = section.replace(
      /(A `@layer` inside `@media` or `@supports` counts[^.]*\.)/,
      '$1 Another sentence stands between them.',
    )

    expect(moved).not.toBe(section)
    expect(residualProblems(moved)).toContain('the residual, right after it')
  })

  it('states each Next.js exclusion, each with its reason', () => {
    expect(problemsOf(EXCLUSION_FACTS, section)).toEqual([])
  })

  it.each(EXCLUSION_FACTS.map((fact) => [fact.name, fact] as const))(
    'control: a section without %s reds the row',
    (name, fact) => {
      const copy = layerOrderOf(without(readme, fact.drop))

      expect(problemsOf(EXCLUSION_FACTS, copy)).toContain(name)
    },
  )
})

/**
 * The items of the "What it does not check" list, one per bullet, folded.
 */
function notCheckedItems(text: string): string[] {
  const after = text.slice(text.indexOf('What it does not check'))
  return after
    .split('\n')
    .reduce<string[]>((items, line) => {
      if (line.startsWith('- ')) return [...items, line.slice(2)]
      if (line.startsWith('  ') && items.length > 0)
        return [...items.slice(0, -1), `${items.at(-1)!} ${line.trim()}`]
      return items
    }, [])
    .map((item) => item.replaceAll(/\s+/g, ' ').trim().toLowerCase())
}

/**
 * Each exclusion's behaviour row, by its subject; the subject of a docs-only exclusion has none.
 */
const BEHAVIOUR_ROWS: readonly (readonly [RegExp, string])[] = [
  [/the pages router/, 'AC-layer-order-guard-17'],
  [/`experimental\.inlinecss`/, 'AC-layer-order-guard-36'],
  [/`next dev`/, 'AC-layer-order-guard-39'],
]

/**
 * What the docs name that no behaviour row shows. The test lists them: client-side navigation,
 * `next/dynamic`, CSS a page's scripts add after it loads, a page that fails on the server,
 * `global-error` and `global-not-found`.
 */
const DOCS_ONLY = [
  'client-side navigation',
  '`next/dynamic`',
  "page's scripts add after it loads",
  'a page that fails on the server',
  '`global-error`',
  '`global-not-found`',
]

const DOCS_ONLY_ROW = 'docs only'

function subjectOf(item: string): string | undefined {
  const row = BEHAVIOUR_ROWS.find(([pattern]) => pattern.test(item))?.[1]
  if (row !== undefined) return row
  return DOCS_ONLY.some((noun) => item.includes(noun)) ? DOCS_ONLY_ROW : undefined
}

/**
 * The titles of the `describe` blocks of the test files of this package and of core, which hold
 * the behaviour rows.
 */
function testTitles(): string[] {
  return [path.join(PACKAGE_DIR, 'test'), path.join(CORE_DIR, 'test')].flatMap((root) =>
    readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.test.ts'))
      .flatMap((file) =>
        readFileSync(path.join(root, file), 'utf8')
          .matchAll(/^\s*describe\('([^']+)'/gm)
          .map((match) => match[1]!)
          .toArray(),
      ),
  )
}

describe('AC-layer-order-guard-24 (Next.js rows): each exclusion is shown as behaviour or listed as docs only', () => {
  it('the list holds five items, and each has a behaviour row or is docs only', () => {
    expect(notCheckedItems(section).map((item) => subjectOf(item))).toEqual([
      'AC-layer-order-guard-17',
      DOCS_ONLY_ROW,
      DOCS_ONLY_ROW,
      'AC-layer-order-guard-36',
      'AC-layer-order-guard-39',
    ])
  })

  it('control: an exclusion with no row and not listed reds the row', () => {
    const copy = section.replace(
      '- `next dev`,',
      '- A preview server, which serves the build.\n- `next dev`,',
    )

    expect(notCheckedItems(copy).map((item) => subjectOf(item))).toContain(undefined)
  })

  it('control: the docs-only noun a bullet names is what puts it in the docs-only list', () => {
    const copy = section.replaceAll(
      /client-side\s+navigation or through `next\/dynamic`/g,
      'late script CSS',
    )

    expect(copy).not.toBe(section)
    expect(notCheckedItems(copy).map((item) => subjectOf(item))).toContain(undefined)
  })

  it('each behaviour row it cites is a test of this package or of core, by its title', () => {
    const titles = testTitles()
    const cited = BEHAVIOUR_ROWS.map(([, row]) => row)
    const isTitled = (row: string): boolean =>
      titles.some((title) => title.startsWith(row) && !/\d/.test(title[row.length] ?? ''))

    expect(cited.filter((row) => !isTitled(row))).toEqual([])
  })
})

const paragraphOf = (text: string): string =>
  text
    .split(/\n\s*\n/)
    .find((block) =>
      block.startsWith(
        'Every `next build` prints `Running next.config.js provided runAfterProductionCompile',
      ),
    ) ?? ''

describe('AC-layer-order-guard-23 (prune README): the hook paragraph names both checks, and links the section', () => {
  const facts: readonly Fact[] = [
    {
      name: 'the atoms check',
      isPresent: (paragraph) =>
        paragraph.includes("checks the build's CSS against the atoms the plugin read"),
      drop: "it checks the build's CSS against the atoms the plugin read, and ",
    },
    {
      name: 'the layer order check, linked to #layer-order',
      isPresent: (paragraph) =>
        paragraph.includes(
          "checks the order in which each App Router route registers Nave's layers ([Layer order](#layer-order))",
        ),
      drop: "checks the order in which each App Router route registers Nave's layers ([Layer order](#layer-order)), and ",
    },
    {
      name: 'it prints the report and stops the build when either is wrong',
      isPresent: (paragraph) =>
        paragraph.includes('prints the report and stops the build when either is wrong'),
      drop: 'it prints the report and stops the build when either is wrong',
    },
  ]

  it('is there, once, and names each check', () => {
    const paragraph = paragraphOf(readme)
    const opening =
      'Every `next build` prints `Running next.config.js provided runAfterProductionCompile'
    expect(readme.split(/\n\s*\n/).filter((block) => block.startsWith(opening))).toHaveLength(1)

    expect(paragraph).not.toBe('')
    expect(problemsOf(facts, paragraph)).toEqual([])
  })

  it('the anchor it links resolves to a heading', () => {
    const slugs = headingsOf(readme).map((heading) => slugOf(heading.title))

    expect(slugs).toContain('layer-order')
  })

  it.each(facts.map((fact) => [fact.name, fact] as const))(
    'control: a paragraph without %s reds the row',
    (name, fact) => {
      const copy = paragraphOf(without(readme, fact.drop).replaceAll(/\s+\n/g, '\n'))

      expect(problemsOf(facts, copy)).toContain(name)
    },
  )
})

/**
 * Every README link the printed Next.js texts hold, as the package it points at and its fragment.
 */
function linksOf(text: string): { fragment: string; packageName: string }[] {
  return text
    .matchAll(
      /https:\/\/github\.com\/navecss\/navecss\/tree\/main\/packages\/([a-z-]+)#([a-z0-9-]+)/g,
    )
    .map((match) => ({ packageName: match[1]!, fragment: match[2]! }))
    .toArray()
}

const ROUTES_ONE = ['/shop (app/shop/loading)']
const ROUTES_THREE = ['/a', '/b', '/c']

/**
 * What the Next.js texts print, with sentinel slots.
 */
function nextTexts(): string[] {
  return [
    nextInversion({
      conditions: [],
      layer: 'sentinel-layer',
      layout: 'app/layout',
      route: '/sentinel',
      stylesheet: 'sentinel.css',
    }),
    nextSomeLayers(ROUTES_THREE),
    nextOtherEntry(ROUTES_ONE),
    nextExternalImport(ROUTES_THREE),
    nextMissingFile(ROUTES_ONE, '.next'),
    nextUnreadableManifest(
      ['server/app/shop/page_client-reference-manifest.js'],
      '.next',
      '16.0.0',
    ),
    nextUnreadableVersion('16.0.0'),
  ]
}

/**
 * The links of `texts` whose fragment is no heading's slug in the README it points at, with the
 * README of `readmes` named by its package.
 */
function unresolved(texts: readonly string[], readmes: Readonly<Record<string, string>>): string[] {
  return texts
    .flatMap((text) => linksOf(text))
    .filter(({ packageName, fragment }) => {
      const target = readmes[packageName]
      return (
        target === undefined ||
        headingsOf(target).every((heading) => slugOf(heading.title) !== fragment)
      )
    })
    .map(({ packageName, fragment }) => `${packageName}#${fragment}`)
}

const coreReadme = readmeOf(CORE_DIR)
const READMES = { core: coreReadme, prune: readme }

/**
 * How many headings of `text` have the slug `layer-order`.
 */
const layerOrderHeadings = (text: string): number =>
  headingsOf(text).filter((heading) => slugOf(heading.title) === 'layer-order').length

describe('AC-layer-order-guard-32 (Next.js texts): each link’s fragment resolves to a heading in the README it points at', () => {
  it('the texts point at core’s #layer-order-on-nextjs and prune’s #layer-order, and nowhere else', () => {
    const seen = new Set(
      nextTexts()
        .flatMap((text) => linksOf(text))
        .map(({ packageName, fragment }) => `${packageName}#${fragment}`),
    )

    expect([...seen].toSorted((a, b) => a.localeCompare(b))).toEqual([
      'core#layer-order-on-nextjs',
      'prune#layer-order',
    ])
  })

  it('every fragment resolves', () => {
    expect(unresolved(nextTexts(), READMES)).toEqual([])
  })

  it('core’s README holds exactly one heading that slugs to layer-order', () => {
    expect(layerOrderHeadings(coreReadme)).toBe(1)
  })

  it('control: a core README without the Next.js recipe heading leaves its fragment unresolved', () => {
    const copy = coreReadme.replace('### Layer order on Next.js', '### Order on Next.js')

    expect(copy).not.toBe(coreReadme)
    expect(unresolved(nextTexts(), { core: copy, prune: readme })).toContain(
      'core#layer-order-on-nextjs',
    )
  })

  it('control: a prune README without the Layer order heading leaves its fragment unresolved', () => {
    const copy = readme.replace('### Layer order', '### Order')

    expect(copy).not.toBe(readme)
    expect(unresolved(nextTexts(), { core: coreReadme, prune: copy })).toContain(
      'prune#layer-order',
    )
  })

  it('control: a second heading that slugs to layer-order in core’s README reds the count', () => {
    const copy = `${coreReadme}\n## Layer order\n`

    expect(layerOrderHeadings(copy)).toBe(2)
  })

  it('control: a fragment in a package no README is given for is reported', () => {
    expect(
      unresolved(['see https://github.com/navecss/navecss/tree/main/packages/other#x'], READMES),
    ).toEqual(['other#x'])
  })

  it('control: a heading the slug rules fold the same way as the fragment resolves it', () => {
    expect(slugOf('Layer order on Next.js')).toBe('layer-order-on-nextjs')
  })
})

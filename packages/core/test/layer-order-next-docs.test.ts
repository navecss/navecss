/**
 * What core's README, ADR 0003 and the two changesets say of the Next.js layer order check:
 * which builds check and that nothing else does (AC-layer-order-guard-23), the dated correction in
 * the ADR (AC-layer-order-guard-25), and the release notes and the peer floor
 * (AC-layer-order-guard-27). The Vite half of these rows is `layer-order-vite-docs.test.ts`;
 * prune's README is read by prune's own `layer-order-next-readme.test.ts`.
 *
 * Every fact is found by the heading it sits under and the nouns it names, never by a whole
 * sentence's bytes, and each has a control: a scratch copy with the fact removed that the same
 * check reports by name.
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import * as collect from '../src/collect.ts'
import { scanForBrainReferences } from './helpers/brain-reference-scan.ts'
import { readTracked, RECIPE_HEADING, REPO_ROOT } from './helpers/layer-order-fences.ts'
import { hasSentence, sectionOrEmpty } from './helpers/layer-order-markdown.ts'
import { changelogEntries, shippedChangesetProse } from './helpers/released-changeset.ts'

const CORE_README = 'packages/core/README.md'
const ADR = 'docs/04-adr/0003-layer-cascade-contract.md'
const CORE_CHANGESET = '.changeset/layer-order-guard-core.md'
const PRUNE_CHANGESET = '.changeset/layer-order-guard-prune.md'
const CORE_CHANGELOG = 'packages/core/CHANGELOG.md'
const PRUNE_CHANGELOG = 'packages/prune/CHANGELOG.md'

/**
 * A pattern that matches `literal` wherever its spaces fall at a line break or a run of spaces,
 * so a control can remove a sentence from text that wraps it.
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

interface Fact {
  readonly name: string
  readonly isPresent: (text: string) => boolean
  /**
   * What a scratch copy drops to lose this fact and no other.
   */
  readonly drop: string
}

const problemsOf = (facts: readonly Fact[], text: string): string[] =>
  facts.filter((fact) => !fact.isPresent(text)).map((fact) => fact.name)

/**
 * The Consequences bullets of the ADR, one string per bullet.
 */
function consequencesBullets(adr: string): string[] {
  return sectionOrEmpty('## Consequences', adr)
    .split(/\n(?=- )/)
    .filter((bullet) => bullet.startsWith('- '))
}

/**
 * The bullet that corrects the precondition's guard for the two build checks: the one that names
 * `withNave()`.
 */
function correctionOf(adr: string): string {
  return (
    consequencesBullets(adr).find(
      (bullet) => bullet.startsWith('- **Correction (') && bullet.includes('`withNave()`'),
    ) ?? ''
  )
}

const setupIntro = (text: string): string =>
  (sectionOrEmpty('## Setup', text).split(RECIPE_HEADING)[0] ?? '').trim()
const recipe = (text: string): string => sectionOrEmpty(RECIPE_HEADING, text)
const postcssRoute = (text: string): string => sectionOrEmpty('#### Next.js', text)
const countNothingElse = (text: string): number => text.match(/nothing else checks/gi)?.length ?? 0

describe('AC-layer-order-guard-23 (core README): which builds check the order, and that nothing else does', () => {
  const readme = readTracked(CORE_README)

  const setupFacts: readonly Fact[] = [
    {
      name: 'two builds check the order and fail on a page that breaks it',
      isPresent: (text) => hasSentence(text, 'two builds check the order', 'fail on a page'),
      drop: 'Two builds check the order and fail on a page that breaks it: ',
    },
    {
      name: 'vite build, the Vite plugin, the pages Vite writes',
      isPresent: (text) =>
        hasSentence(text, '`vite build`', 'the vite plugin', 'on the pages vite writes'),
      drop: '`vite build` with\n[the Vite plugin](#layer-order), on the pages Vite writes, and ',
    },
    {
      name: 'next build with withNave() on the App Router, linked to prune’s Layer order',
      isPresent: (text) =>
        hasSentence(text, '`next build`', '`withnave()`', 'packages/prune#layer-order') &&
        hasSentence(text, '`withnave()`', 'on the app router'),
      drop: '`next build` with\n[`withNave()`](https://github.com/navecss/navecss/tree/main/packages/prune#layer-order) on the\nApp Router',
    },
    {
      name: 'nothing else checks it',
      isPresent: (text) => hasSentence(text, 'nothing else checks it'),
      drop: 'Nothing else checks it.',
    },
  ]

  it('Setup names the two builds that check, in its own paragraph before the Next.js recipe', () => {
    expect(problemsOf(setupFacts, setupIntro(readme))).toEqual([])
  })

  it('"nothing else checks it" is stated once in the whole README, and it is in Setup', () => {
    expect(countNothingElse(readme)).toBe(1)
    expect(countNothingElse(setupIntro(readme))).toBe(1)
  })

  it.each(setupFacts.map((fact) => [fact.name, fact] as const))(
    'control: a Setup without %s reds the row',
    (name, fact) => {
      const copy = without(readme, fact.drop)

      expect(problemsOf(setupFacts, setupIntro(copy))).toContain(name)
    },
  )

  it('control: a README that says it twice reds the count', () => {
    const twice = readme.replace(
      RECIPE_HEADING,
      () => `Nothing else checks the order either.\n\n${RECIPE_HEADING}`,
    )

    expect(countNothingElse(twice)).toBe(2)
  })

  const recipeFacts: readonly Fact[] = [
    {
      name: 'next build with withNave() checks the App Router routes it can read and stops',
      isPresent: (text) =>
        hasSentence(
          text,
          '`next build`',
          '`withnave()`',
          'checks the order of each app router route it can read',
          'stops on a route that breaks it',
        ),
      drop: 'checks\nthe order of each App Router route it can read and stops on a route that breaks it',
    },
    {
      name: 'its README says what it does not check, experimental.inlineCss included',
      isPresent: (text) =>
        hasSentence(text, 'its readme says what it does not check', '`experimental.inlinecss`'),
      drop: 'its README\nsays what it does not check, `experimental.inlineCss` included',
    },
    {
      name: 'the PostCSS plugin does not check the order',
      isPresent: (text) => hasSentence(text, 'the postcss plugin does not check the order'),
      drop: 'The PostCSS plugin does not check\nthe order.',
    },
  ]

  it('the Next.js recipe says what `next build` checks and that the PostCSS plugin does not', () => {
    expect(problemsOf(recipeFacts, recipe(readme))).toEqual([])
  })

  it.each(recipeFacts.map((fact) => [fact.name, fact] as const))(
    'control: a recipe without "%s" reds the row',
    (name, fact) => {
      const copy = without(readme, fact.drop)

      expect(problemsOf(recipeFacts, recipe(copy))).toContain(name)
    },
  )

  const postcssFacts: readonly Fact[] = [
    {
      name: 'the PostCSS plugin does not check it',
      isPresent: (text) => hasSentence(text, 'this plugin does not check it'),
      drop: 'This plugin does\nnot check it; ',
    },
    {
      name: 'withNave() from @navecss/prune does',
      isPresent: (text) => hasSentence(text, '`withnave()` from `@navecss/prune` does'),
      drop: '`withNave()` from `@navecss/prune` does.',
    },
  ]

  it('the PostCSS route for Next.js says the plugin does not check the order and withNave() does', () => {
    expect(problemsOf(postcssFacts, postcssRoute(readme))).toEqual([])
  })

  it.each(postcssFacts.map((fact) => [fact.name, fact] as const))(
    'control: a PostCSS route without "%s" reds the row',
    (name, fact) => {
      const copy = without(readme, fact.drop)

      expect(problemsOf(postcssFacts, postcssRoute(copy))).toContain(name)
    },
  )
})

/**
 * The exclusions the correction names, each with its reason where the text gives one, and the
 * residual. A scratch copy loses one of these and no other.
 */
const EXCLUSION_FACTS: readonly Fact[] = [
  {
    name: 'the Pages Router, with its inline statement the build cannot see',
    isPresent: (text) =>
      hasSentence(text, 'the pages router', '`pages/_document`', 'the build cannot see'),
    drop: 'the Pages Router, whose\n  working recipe is an inline statement in `pages/_document` that the build cannot see; ',
  },
  {
    name: 'client-side navigation',
    isPresent: (text) =>
      hasSentence(text, 'css that arrives after a page loads', 'client-side navigation'),
    drop: 'client-side navigation, ',
  },
  {
    name: '`next/dynamic`',
    isPresent: (text) => hasSentence(text, 'css that arrives after a page loads', '`next/dynamic`'),
    drop: '`next/dynamic`, ',
  },
  {
    name: 'a lazily imported module',
    isPresent: (text) =>
      hasSentence(text, 'css that arrives after a page loads', 'a lazily imported module'),
    drop: ', a lazily imported module',
  },
  {
    name: 'experimental.inlineCss, where the check does not run',
    isPresent: (text) =>
      hasSentence(text, '`experimental.inlinecss`', 'with which the check does not run'),
    drop: "Next.js's `experimental.inlineCss`, with which the check does not run; ",
  },
  {
    name: 'the dev servers',
    isPresent: (text) => hasSentence(text, 'the dev servers'),
    drop: 'the dev servers; ',
  },
  {
    name: 'builds whose HTML pages Vite does not write, Astro named, with the reason',
    isPresent: (text) =>
      hasSentence(
        text,
        'html pages vite does not write',
        'astro',
        'the framework writes the pages and decides their order',
      ),
    drop: "a build\n  whose HTML pages Vite does not write, Astro's included, where the framework writes the pages and\n  decides their order; ",
  },
  {
    name: 'every build that uses neither plugin',
    isPresent: (text) => hasSentence(text, 'every build that uses neither plugin'),
    drop: 'and every build that uses neither plugin',
  },
  {
    name: 'the residual: the build counts a conditional @layer whose condition is false, and the order statement first clears it',
    isPresent: (text) =>
      hasSentence(
        text,
        'cannot know which conditions hold where a page is viewed',
        'condition is false too',
        'putting the order statement first clears that false failure',
      ),
    drop: 'the build cannot know\n  which conditions hold where a page is viewed, so it counts one whose condition is false too, and\n  putting the order statement first clears that false failure',
  },
]

describe('AC-layer-order-guard-23 (ADR 0003): the correction names what is still guarded by documentation only', () => {
  const adr = readTracked(ADR)

  it('names every exclusion, the unguarded builds, and the residual', () => {
    expect(problemsOf(EXCLUSION_FACTS, correctionOf(adr))).toEqual([])
  })

  it('lists the exclusions after the words "still guarded by documentation only", never among the checks', () => {
    const body = correctionOf(adr).replaceAll(/\s+/g, ' ').toLowerCase()
    const marker = body.indexOf('still guarded by documentation only')

    expect(marker).toBeGreaterThan(0)
    for (const noun of ['`next/dynamic`', 'the dev servers', '`experimental.inlinecss`']) {
      expect(body.indexOf(noun), noun).toBeGreaterThan(marker)
    }
  })

  it.each(EXCLUSION_FACTS.map((fact) => [fact.name, fact] as const))(
    'control: an ADR without "%s" reds the row',
    (name, fact) => {
      const copy = without(adr, fact.drop)

      expect(problemsOf(EXCLUSION_FACTS, correctionOf(copy))).toContain(name)
    },
  )
})

/**
 * The rest of the correction (AC-layer-order-guard-25).
 */
const CORRECTION_FACTS: readonly Fact[] = [
  {
    name: 'the two checked hosts',
    isPresent: (text) =>
      hasSentence(
        text,
        '`naveplugin()`',
        '`@navecss/core/vite`',
        '`withnave()`',
        '`@navecss/prune`',
      ),
    drop: ', and `withNave()` from `@navecss/prune`, for\n  each Next.js App Router route',
  },
  {
    name: 'they replay, and never look for the statement’s bytes, with the Lightning CSS reason',
    isPresent: (text) =>
      hasSentence(text, 'replay', "the statement's bytes", 'lightning css', 'turbopack', 'vite'),
    drop: ', because Lightning CSS, inside\n  Turbopack and inside Vite, rewrites the statement into other forms while keeping the order it\n  registers',
  },
  {
    name: 'a conditional @layer counts, the media attribute included',
    isPresent: (text) =>
      hasSentence(text, '`@media`', '`@supports`', 'a `media` attribute', 'counts as registering'),
    drop: ', or under a `media` attribute,',
  },
  {
    name: 'a consumer’s own name registered ahead of Nave’s passes',
    isPresent: (text) =>
      hasSentence(text, "a consumer's own name registered ahead of nave's passes", 'decision 3'),
    drop: "A consumer's own name registered\n  ahead of Nave's passes, as decision 3 allows.",
  },
  {
    name: 'withNave() fails only on a list it read whole',
    isPresent: (text) => hasSentence(text, '`withnave()`', 'fails only on a list it read whole'),
    drop: 'it fails only on a list it read\n  whole, ',
  },
  {
    name: 'withNave() warns once per reason, listing the routes',
    isPresent: (text) =>
      hasSentence(text, '`withnave()`', 'in one warning per reason listing them'),
    drop: 'in one warning per reason listing them, ',
  },
  {
    name: 'withNave() passes a route that uses no Nave CSS',
    isPresent: (text) => hasSentence(text, '`withnave()`', 'passes a route that uses no nave css'),
    drop: 'and\n  passes a route that uses no Nave CSS',
  },
  {
    name: 'the order-proof form for a consumer is to restate',
    isPresent: (text) => hasSentence(text, 'the order-proof form for a consumer is to restate'),
    drop: 'The order-proof form for a consumer\n  is to restate: ',
  },
  {
    name: 'a stylesheet that opens with the layers import registers the seven names first',
    isPresent: (text) =>
      hasSentence(
        text,
        "`@import url('@navecss/core/layers');`",
        'registers the seven names before its own layers',
        'wherever it loads',
      ),
    drop: "a stylesheet that opens with `@import url('@navecss/core/layers');`, or with the\n  statement itself, registers the seven names before its own layers wherever it loads",
  },
  {
    name: 'that held on Next.js, Turbopack, webpack and CSS Modules, and decision 2 gives it to every registry copy',
    isPresent: (text) =>
      hasSentence(
        text,
        'that held on next.js',
        'turbopack',
        'webpack',
        'css modules included',
        'decision 2',
      ),
    drop: 'That held on\n  Next.js, on Turbopack and on webpack, CSS Modules included, and it is the form decision 2 already\n  gives every registry copy.',
  },
  {
    name: 'an @import of another site’s stylesheet defeats every form written inside the CSS',
    isPresent: (text) =>
      hasSentence(
        text,
        "an `@import` of another site's stylesheet defeats every form written inside the css",
      ),
    drop: "An `@import` of another site's stylesheet defeats every form written\n  inside the CSS: ",
  },
  {
    name: 'Vite and Turbopack move it above the statement, webpack below the rules, Next.js above a layers entry',
    isPresent: (text) =>
      hasSentence(
        text,
        'vite and turbopack move it above the statement',
        'webpack moves it below the rules where the browser ignores it',
        'next.js can move it above a layers entry the root layout imports first',
      ),
    drop: 'Vite and Turbopack move it above the statement, webpack moves it below the rules\n  where the browser ignores it, and Next.js can move it above a layers entry the root layout imports\n  first',
  },
  {
    name: 'the measured versions',
    isPresent: (text) =>
      /\(measured on Vite \d+(?:\.\d+)* and on Next\.js \d+\.\d+\.\d+(?: and \d+\.\d+\.\d+)*\)/i.test(
        text.replaceAll(/\s+/g, ' '),
      ),
    drop: ' (measured on Vite 8 and on Next.js 16.2.0 and 16.5.1)',
  },
  {
    name: 'the link after Nave’s stylesheets on the App Router, or the inline statement on Vite',
    isPresent: (text) =>
      hasSentence(
        text,
        'loaded instead by a `<link>`',
        "after nave's stylesheets",
        "next.js's app router",
        'inline statement on vite',
      ),
    drop: "Such a stylesheet is loaded instead by a `<link>`\n  that comes after Nave's stylesheets on Next.js's App Router, or behind an inline statement on\n  Vite, ",
  },
  {
    name: 'both builds warn on it rather than fail',
    isPresent: (text) =>
      hasSentence(
        text,
        'both builds warn on it rather than fail',
        'cannot read which layers it declares',
      ),
    drop: 'and both builds warn on it rather than fail, because they cannot read which layers it\n  declares',
  },
  {
    name: 'an inline statement fails on the App Router: Next.js places its stylesheets ahead of everything a layout writes into <head>',
    isPresent: (text) =>
      hasSentence(text, "on next.js's app router an inline statement does not work") &&
      hasSentence(
        text,
        'next.js places its stylesheets ahead of everything a layout writes into `<head>`',
        '`precedence` style included',
      ),
    drop: "On Next.js's App Router an inline statement does not work: Next.js places its\n  stylesheets ahead of everything a layout writes into `<head>`, so an inline `<style>`, React's\n  `precedence` style included, comes after them.",
  },
  {
    name: 'never "every other child" of <head>',
    isPresent: (text) => !/every other child/i.test(text),
    // The control adds the claim; the fact is absence, so it is checked below on its own.
    drop: '',
  },
  {
    name: 'injecting the statement was considered and refused',
    isPresent: (text) => hasSentence(text, 'injecting the statement was considered and refused'),
    drop: 'Injecting the statement was considered and refused.',
  },
  {
    name: 'refusal reason: withNave() cannot place an inline statement ahead of Next.js’s stylesheets',
    isPresent: (text) =>
      hasSentence(text, '`withnave()` cannot place an inline statement ahead of next.js'),
    drop: "`withNave()` cannot place an inline statement ahead of Next.js's stylesheets, and ",
  },
  {
    name: 'refusal reason: an insertion made in the browser would break the zero-runtime invariant, ADR 0004',
    isPresent: (text) =>
      hasSentence(
        text,
        'insertion made in the browser would break the zero-runtime invariant',
        'adr 0004',
      ),
    drop: ' an insertion\n  made in the browser would break the zero-runtime invariant ([ADR\n  0004](0004-zero-runtime-scope.md))',
  },
  {
    name: 'prepending rewrites the consumer’s bytes',
    isPresent: (text) =>
      hasSentence(
        text,
        'prepending the statement to every consumer stylesheet',
        "rewrites the consumer's bytes",
      ),
    drop: ", but it rewrites the consumer's bytes, close to the ground on which the first alternative\n  below was rejected, and it would",
  },
  {
    name: 'prepending would silently move a lawful consumer name',
    isPresent: (text) =>
      hasSentence(
        text,
        "silently move a name the consumer placed ahead of nave's on purpose",
        'lawful',
      ),
    drop: "silently move a name the consumer placed ahead of Nave's on\n  purpose, which decision 3 calls lawful",
  },
  {
    name: 'the first two sentences of the bullet above stay true',
    isPresent: (text) => hasSentence(text, 'the first two sentences of the bullet above stay true'),
    drop: 'The first two sentences of the bullet above stay true.',
  },
]

/**
 * What the ADR's correction is missing at the level of the whole file: its date, and the two
 * sentences it keeps.
 */
function adrProblems(adr: string): string[] {
  const bullets = consequencesBullets(adr)
  const correction = correctionOf(adr)
  const date = /^- \*\*Correction \(([^)]*)\):\*\*/.exec(correction)?.[1] ?? ''
  const kept = bullets.findIndex((bullet) =>
    bullet.replaceAll(/\s+/g, ' ').startsWith('- Nothing in the browser checks the precondition.'),
  )
  const keptSentences = (bullets[kept] ?? '')
    .replaceAll(/\s+/g, ' ')
    .replace(/^- /, '')
    .split(/(?<=\.)\s+/)
  const checks: Readonly<Record<string, boolean>> = {
    'a bullet that names the correction and withNave()': correction !== '',
    'a real date, not the placeholder':
      /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)),
    'the first Consequences sentence is kept': (keptSentences[0] ?? '').startsWith(
      'Nothing in the browser checks the precondition.',
    ),
    'the second Consequences sentence is kept': (keptSentences[1] ?? '').startsWith(
      'A runtime check would violate the zero-runtime invariant',
    ),
    'the correction sits right after the bullet it corrects':
      kept !== -1 && bullets[kept + 1] === correction,
  }
  return Object.entries(checks)
    .filter(([, isPresent]) => !isPresent)
    .map(([name]) => name)
}

describe('AC-layer-order-guard-25: ADR 0003 carries the dated correction and keeps its first two Consequences sentences', () => {
  const adr = readTracked(ADR)
  const facts = CORRECTION_FACTS.filter((fact) => fact.drop !== '')

  it('the file-level facts hold', () => {
    expect(adrProblems(adr)).toEqual([])
  })

  it('the correction states every fact', () => {
    expect(problemsOf(CORRECTION_FACTS, correctionOf(adr))).toEqual([])
  })

  it('makes no claim that the Pages Router or Astro is checked: each is named only in the unguarded list', () => {
    const body = correctionOf(adr).replaceAll(/\s+/g, ' ').toLowerCase()
    const start = body.indexOf('still guarded by documentation only')
    const end = body.indexOf('the order-proof form')

    expect(start).toBeGreaterThan(0)
    expect(end).toBeGreaterThan(start)
    for (const noun of ['pages router', 'astro']) {
      expect(body.includes(noun), noun).toBe(true)
      expect(body.slice(0, start).includes(noun), `${noun} before the list`).toBe(false)
      expect(body.slice(end).includes(noun), `${noun} after the list`).toBe(false)
    }
  })

  it.each(facts.map((fact) => [fact.name, fact] as const))(
    'control: an ADR without "%s" reds the row',
    (name, fact) => {
      const copy = without(adr, fact.drop)

      expect(problemsOf(CORRECTION_FACTS, correctionOf(copy))).toContain(name)
    },
  )

  it('control: a correction that says "every other child" reds the row', () => {
    const copy = without(adr, 'ahead of everything a layout writes into `<head>`').replace(
      'so an inline',
      'ahead of every other child of `<head>`, so an inline',
    )

    expect(problemsOf(CORRECTION_FACTS, correctionOf(copy))).toContain(
      'never "every other child" of <head>',
    )
  })

  it('control: the placeholder date reds the row', () => {
    const copy = adr.replace(
      /\*\*Correction \(\d{4}-\d{2}-\d{2}\):\*\* "guarded/,
      '**Correction (YYYY-MM-DD):** "guarded',
    )

    expect(copy).not.toBe(adr)
    expect(adrProblems(copy)).toContain('a real date, not the placeholder')
  })

  it.each([
    ['the first Consequences sentence is kept', 'Nothing in the browser checks the precondition.'],
    [
      'the second Consequences sentence is kept',
      'A runtime check would violate the zero-runtime invariant',
    ],
  ])('control: an ADR without "%s" reds the row', (name, sentence) => {
    const copy = adr.replace(loose(sentence), 'Something else.')

    expect(copy).not.toBe(adr)
    expect(adrProblems(copy)).toContain(name)
  })

  it('control: a claim that the Pages Router is checked reds the placement row', () => {
    const copy = adr.replace(
      '`withNave()` from `@navecss/prune`, for',
      '`withNave()` from `@navecss/prune`, which also checks the Pages Router, for',
    )
    const body = correctionOf(copy).replaceAll(/\s+/g, ' ').toLowerCase()

    expect(body.slice(0, body.indexOf('still guarded by documentation only'))).toContain(
      'pages router',
    )
  })
})

/**
 * The version a semver string names, as three numbers.
 */
const partsOf = (version: string): [number, number, number] => {
  const [major = 0, minor = 0, patch = 0] = version.split('.').map(Number)
  return [major, minor, patch]
}

function compareVersions(left: string, right: string): number {
  const a = partsOf(left)
  const b = partsOf(right)
  return a.reduce((found, part, index) => (found === 0 ? part - b[index]! : found), 0)
}

const nextMinor = (version: string): string => {
  const [major, minor] = partsOf(version)
  return `${major}.${minor + 1}.0`
}

/**
 * What `pnpm pack` writes for a `workspace:^` range at release: a caret and the workspace
 * package's version at that time. Any other range is written as it is.
 */
const rangeAfterPack = (range: string, versionAtRelease: string): string =>
  range === 'workspace:^' ? `^${versionAtRelease}` : range

const floorOf = (range: string): string | undefined => /^\^(\d+\.\d+\.\d+)$/.exec(range)?.[1]

const packageJson = (
  file: string,
): { peerDependencies?: Record<string, string>; version: string } =>
  JSON.parse(readTracked(file)) as { peerDependencies?: Record<string, string>; version: string }

/**
 * The text of the changeset at `file` and the bump it ships: from its front matter while it is
 * pending, from the CHANGELOG heading its entry sits under once a release has consumed it.
 */
function shipped(
  file: string,
  changelog: string,
  name: string,
  opening: string,
): { readonly bump: string; readonly text: string } {
  const text = shippedChangesetProse(
    path.join(REPO_ROOT, file),
    path.join(REPO_ROOT, changelog),
    opening,
  )
  const pending = new RegExp(String.raw`^---\n'${name}': (\w+)\n---`).exec(text)
  if (pending) return { bump: pending[1]!, text }
  const entry = changelogEntries(readTracked(changelog)).find((item) => item.text === text)
  return { bump: entry?.kind.replace(/ Changes$/, '').toLowerCase() ?? '', text }
}

/**
 * Words that belong to the brain's own process and not to a release note.
 */
const REVIEW_VOCABULARY =
  /\b(?:findings?|reviewers?|personas?|acceptance criteri(?:on|a)|decision \d+|round \d+)\b/i

/**
 * What the prune changeset is missing, by name, for its text and the bump it ships.
 */
function pruneChangesetProblems(text: string, bump: string): string[] {
  const body = text.replaceAll(/\s+/g, ' ')
  const lower = body.toLowerCase()
  const notChecked = /([^.]*) are not checked/.exec(lower)?.[1] ?? ''
  const checks: Readonly<Record<string, boolean>> = {
    'a @navecss/prune minor': bump === 'minor',
    'the failure notice, naming the build':
      body.includes('`next build` now fails') && body.includes('where it passed before'),
    'the withNave() check': body.includes('`withNave()`'),
    'the route’s stylesheets are read in order and replayed':
      lower.includes('root layout first') && lower.includes('replays the layers'),
    'the fix: the layers import first in the root layout':
      lower.includes('`@navecss/core/layers`') &&
      lower.includes('first import of your root layout'),
    'an inline <style> does not fix it on the App Router':
      lower.includes('an inline `<style>` does not fix it') && lower.includes('app router'),
    'the residual':
      lower.includes('counts even where its condition is false') &&
      lower.includes('the same fix clears that'),
    'it stops only on a list it read whole': lower.includes('only on a list it read whole'),
    'warnings come one per reason': lower.includes('in one warning per reason'),
    'a route that uses no Nave CSS passes': lower.includes('a route that uses no nave css passes'),
    'an @import of another site’s stylesheet ahead of Nave’s layers is a warning reason':
      lower.includes(
        "one reason is an `@import` of another site's stylesheet ahead of nave's layers",
      ),
    'a <link> in the root layout is the fix for it': lower.includes('`<link>` in the root layout'),
    'with experimental.inlineCss set the check does not run': lower.includes(
      '`experimental.inlinecss` set the check does not run',
    ),
    'upgrade with core':
      lower.includes('`@navecss/core` at the same version') &&
      lower.includes('upgrade the two together'),
    'the unchecked set is named, and only R6’s: Pages Router, client-side navigation, next/dynamic, next dev':
      ['the pages router', 'client-side navigation', '`next/dynamic`', '`next dev`'].every((noun) =>
        notChecked.includes(noun),
      ),
  }
  return Object.entries(checks)
    .filter(([, isPresent]) => !isPresent)
    .map(([name]) => name)
}

/**
 * The items of the "are not checked" sentence, split on its commas and conjunctions.
 */
function notCheckedItems(text: string): string[] {
  const sentence = /([^.]*) are not checked/.exec(text.replaceAll(/\s+/g, ' '))?.[1] ?? ''
  return sentence
    .split(/,\s*(?:and\s+)?|\s+and\s+/)
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item !== '')
}

/**
 * The exclusions the docs name for Next.js. A changeset may list only these.
 */
const EXCLUSION_SET: readonly RegExp[] = [
  /pages router/,
  /client-side navigation/,
  /`next\/dynamic`/,
  /`next dev`/,
  /^css that arrives on client-side navigation or through `next\/dynamic`$/,
  /experimental\.inlinecss/,
  /html pages vite does not write/,
  /dev server/,
  /scripts add after it loads/,
]

const isInExclusionSet = (item: string): boolean =>
  EXCLUSION_SET.some((pattern) => pattern.test(item))

describe('AC-layer-order-guard-27 (prune): the prune changeset', () => {
  const { bump, text } = shipped(
    PRUNE_CHANGESET,
    PRUNE_CHANGELOG,
    '@navecss/prune',
    '`next build` now fails on an App Router route',
  )

  it('is a @navecss/prune minor that says everything the release owes', () => {
    expect(pruneChangesetProblems(text, bump)).toEqual([])
  })

  it('holds no private tracker reference, persona id, dated id or review vocabulary', () => {
    expect(() => scanForBrainReferences(text, PRUNE_CHANGESET)).not.toThrow()
    expect(REVIEW_VOCABULARY.exec(text)).toBeNull()
  })

  it('lists only exclusions the docs name', () => {
    const items = notCheckedItems(text)

    expect(items.length).toBeGreaterThan(0)
    expect(items.filter((item) => !isInExclusionSet(item))).toEqual([])
  })

  it('control: an exclusion the docs do not name reds the row', () => {
    const copy = text.replace(
      loose('and `next dev` are not checked'),
      'and `next dev` and the preview server are not checked',
    )

    expect(copy).not.toBe(text)
    expect(notCheckedItems(copy).filter((item) => !isInExclusionSet(item))).not.toEqual([])
  })

  it('control: a patch bump reds the row', () => {
    expect(pruneChangesetProblems(text, 'patch')).toContain('a @navecss/prune minor')
  })

  it.each([
    [
      'the failure notice, naming the build',
      (copy: string) => copy.replace(/where it\s+passed before/, 'as before'),
    ],
    [
      'the failure notice, naming the build',
      (copy: string) => copy.replace('`next build` now fails', 'The build now fails'),
    ],
    ['the withNave() check', (copy: string) => copy.replaceAll('`withNave()`', 'the wrapper')],
    ['the residual', (copy: string) => copy.replace(/the same\s+fix clears that/, 'nothing more')],
    [
      'warnings come one per reason',
      (copy: string) => copy.replace(/in one\s+warning per reason/, 'in a warning'),
    ],
    [
      'a route that uses no Nave CSS passes',
      (copy: string) =>
        copy.replace(/a route that uses no\s+Nave CSS passes/, 'a route is checked'),
    ],
    [
      'an @import of another site’s stylesheet ahead of Nave’s layers is a warning reason',
      (copy: string) => copy.replace(/One reason is an `@import`/, 'One reason is a link'),
    ],
    [
      'a <link> in the root layout is the fix for it',
      (copy: string) => copy.replace('`<link>` in the root layout', 'script'),
    ],
    [
      'with experimental.inlineCss set the check does not run',
      (copy: string) => copy.replace(/the check does not\s+run/, 'the check runs'),
    ],
    ['upgrade with core', (copy: string) => copy.replace(/upgrade the two\s+together/, 'upgrade')],
  ])('control: a copy without %s reds the row', (name, change) => {
    const copy = change(text)

    expect(copy).not.toBe(text)
    expect(pruneChangesetProblems(copy, bump)).toContain(name)
  })

  it('control: review vocabulary in the text reds the scan', () => {
    expect(REVIEW_VOCABULARY.exec(`${text}\nThis closes a finding of the review.\n`)).not.toBeNull()
  })
})

const readerNames = (body: string): string[] =>
  Object.keys(collect).filter((name) => body.includes(`\`${name}()\``))
const lastParagraph = (body: string): string =>
  body
    .trimEnd()
    .split(/\n\s*\n/)
    .at(-1) ?? ''

describe('AC-layer-order-guard-27 (core): the core changeset names the reader’s second user', () => {
  const { text } = shipped(
    CORE_CHANGESET,
    CORE_CHANGELOG,
    '@navecss/core',
    '`vite build` now fails on a page',
  )

  it('its last paragraph names the reader by its export and says @navecss/prune uses it too', () => {
    const last = lastParagraph(text).replaceAll(/\s+/g, ' ')

    expect(readerNames(last)).toContain('replayLayerOrder')
    expect(last).toContain("`@navecss/prune`'s")
    expect(hasSentence(last, '`@navecss/prune`', 'use')).toBe(true)
  })

  it('holds no review vocabulary', () => {
    expect(REVIEW_VOCABULARY.exec(text)).toBeNull()
  })

  it('control: a last paragraph that does not name @navecss/prune reds the row', () => {
    const copy = text.replace(loose("this check and `@navecss/prune`'s use"), 'this check uses')

    expect(copy).not.toBe(text)
    expect(lastParagraph(copy)).not.toContain('@navecss/prune')
  })

  it('control: a last paragraph that names a reader that is not an export reds the row', () => {
    const copy = text.replace('`replayLayerOrder()`', '`<reader>()`')

    expect(copy).not.toBe(text)
    expect(readerNames(lastParagraph(copy))).toEqual([])
  })
})

describe('AC-layer-order-guard-27 (peer): prune’s peer range on @navecss/core has a floor equal to the version that exports the reader', () => {
  const core = packageJson('packages/core/package.json')
  const prune = packageJson('packages/prune/package.json')
  const isCorePending = existsSync(path.join(REPO_ROOT, CORE_CHANGESET))

  /**
   * The core version that first exports the reader. While the core changeset is pending, the next
   * release is a minor of the fixed group, so it is core's next minor. Once the release has
   * consumed it, the CHANGELOG heading above the entry says.
   */
  function exportingVersion(): string {
    if (isCorePending) return nextMinor(core.version)
    const lines = readTracked(CORE_CHANGELOG).split('\n')
    const at = lines.findIndex((line) => line.includes('replayLayerOrder'))
    const heading = lines.slice(0, at).findLast((line) => /^## \d+\.\d+\.\d+/.test(line))
    return /^## (\d+\.\d+\.\d+)/.exec(heading ?? '')?.[1] ?? ''
  }

  /**
   * The core version `pnpm pack` writes into the peer range: `workspace:^` becomes a caret and
   * core's version at the time of the release, so the floor is that version. A release that
   * consumes the pending changesets bumps core first, so the pending case is core's next minor.
   */
  const versionAtRelease = isCorePending ? nextMinor(core.version) : core.version

  it('the reader is an export of core’s collect subpath', () => {
    const exports = JSON.parse(readTracked('packages/core/package.json')) as {
      exports: Record<string, unknown>
    }

    expect(Object.keys(exports.exports)).toContain('./collect')
    expect(Object.keys(collect)).toContain('replayLayerOrder')
  })

  it('the peer range is workspace:^, which packs to a caret on core’s version', () => {
    expect(prune.peerDependencies?.['@navecss/core']).toBe('workspace:^')
  })

  it('packs to a floor at least the version that exports the reader, and equal while the core changeset is pending', () => {
    const floor = floorOf(
      rangeAfterPack(prune.peerDependencies?.['@navecss/core'] ?? '', versionAtRelease),
    )

    expect(floor).toBeDefined()
    expect(compareVersions(floor!, exportingVersion())).toBeGreaterThanOrEqual(0)
  })

  it.runIf(isCorePending)('is exactly that version while the core changeset is pending', () => {
    const floor = floorOf(
      rangeAfterPack(prune.peerDependencies?.['@navecss/core'] ?? '', versionAtRelease),
    )

    expect(floor).toBe(exportingVersion())
  })

  it.each([
    ['a range with no floor', '>=0.1.0'],
    ['a floor below the version that exports the reader', '^0.1.0'],
    ['an exact workspace link', 'workspace:*'],
  ])('control: %s reds the row', (_name, range) => {
    const floor = floorOf(rangeAfterPack(range, versionAtRelease))

    expect(floor === undefined || compareVersions(floor, exportingVersion()) < 0).toBe(true)
  })

  it('the changeset file for core is still read from the tree', () => {
    expect(
      readFileSync(path.join(REPO_ROOT, isCorePending ? CORE_CHANGESET : CORE_CHANGELOG), 'utf8'),
    ).toContain('replayLayerOrder')
  })
})

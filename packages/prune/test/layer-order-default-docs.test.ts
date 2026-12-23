/**
 * What the READMEs, ADR 0003 and the two changesets say of a stylesheet outside a route's layouts
 * and page: the rule, the fix, which documents the check judges, and what Next.js 16.5.1 does with
 * a page that fails on the server. Each fact has a control: a scratch copy without it, or with a
 * removed sentence back, is reported by name.
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Fact, Removed } from './helpers/layer-order-placed-docs.ts'

import {
  changelogEntries,
  shippedChangesetProse,
} from '../../core/test/helpers/released-changeset.ts'
import {
  flat,
  missingFacts,
  REMOVED,
  statedAgain,
  without,
} from './helpers/layer-order-placed-docs.ts'
import { headingsOf, PACKAGE_DIR, readmeOf, REPO_ROOT, sectionOf } from './support/readme.ts'

const CORE_DIR = path.join(REPO_ROOT, 'packages/core')

/**
 * The text under a heading of a README, on one line.
 */
function section(directory: string, title: string): string {
  const readme = readmeOf(directory)
  return flat(sectionOf(readme, headingsOf(readme), title))
}

const prune = section(PACKAGE_DIR, 'Layer order')
const core = section(CORE_DIR, 'Layer order on Next.js')

const PRUNE_FACTS: readonly Fact[] = [
  {
    subject:
      'what counts: a stylesheet that registers one of Nave’s layers, a bare parent included',
    words:
      "- A stylesheet that registers one of Nave's layers, in a `template`, a `loading`, `error` or `not-found` boundary, a parallel-route slot or any other entry that is neither a layout nor the page. A bare `@layer tokens` or `@layer components` counts as one.",
  },
  {
    subject: 'where it is placed: after the layouts above the entry',
    words:
      'Next.js links that stylesheet after the layouts above that entry, and the build cannot read where.',
  },
  {
    subject: 'all seven registered before it: it is ignored',
    words: 'It is ignored if those layouts register all seven first, outside any condition.',
  },
  {
    subject:
      'one that orders itself is ignored only when the layouts and the page do too, or register none',
    words:
      "So is one that opens with `@import url('@navecss/core/layers');`, if the layouts and the page also register all seven first, or none.",
  },
  {
    subject: 'otherwise the entry is named, with the fix',
    words:
      'Otherwise the warning names the entry, and this clears it: make `@navecss/core/layers` the first import of the root layout.',
  },
  {
    subject: 'the second step for an entry above the root layout, and why',
    words:
      'That import does not reach an entry above the root layout, as `app/template` is above `app/(shop)/layout`: open its stylesheet with that `@import` too.',
  },
  {
    subject:
      'an inversion stops the build, unless a template, loading or slot stylesheet may come first',
    words:
      "an inversion in a layout or the page stops the build, unless a `template`, `loading` or slot stylesheet that registers one of Nave's layers, or that the build cannot read whole, may come ahead of it: that route gets the warning.",
  },
  {
    subject: 'a failure file outside a slot never prevents the stop',
    words:
      'An `error`, `forbidden`, `global-error`, `not-found` or `unauthorized` file outside a slot never prevents the stop, because an ordinary page load does not link its stylesheet.',
  },
  {
    subject: 'the check judges pages whose stylesheets Next.js links',
    words: 'The check judges pages whose stylesheets Next.js links.',
  },
  {
    subject: 'not judged: a page that fails on the server on Next.js 16.5.1',
    words:
      'When a page throws or calls `notFound()` with no Suspense boundary above it, Next.js 16.5.1 links none, and the browser adds them in no fixed order',
  },
  {
    subject: 'not judged: global-error and global-not-found',
    words:
      '`global-error` and `global-not-found` are documents of their own, without the root layout.',
  },
  {
    subject: 'a file that replaces the root layout needs an external stylesheet’s link itself',
    words:
      'A file that replaces the root layout, such as `global-error` or an `error` above it, needs that `<link>` itself.',
  },
]

const CORE_FACTS: readonly Fact[] = [
  {
    subject:
      'the first import comes first, unless a file above the root layout brings a stylesheet',
    words:
      'So on every page whose stylesheets Next.js links, the first import of the root layout comes first, unless a file above that layout, such as `app/template` where the root layout is `app/(shop)/layout`, brings a stylesheet of its own.',
  },
  {
    subject: 'a file that replaces the root layout needs the link itself',
    words:
      'A file that replaces the root layout, such as `global-error`, needs that `<link>` itself.',
  },
  {
    subject: 'the @import form holds on every page whose stylesheets Next.js links',
    words:
      "That stylesheet then registers Nave's seven layers before its own on every page whose stylesheets Next.js links.",
  },
  {
    subject: 'a page that fails on the server has no such links on Next.js 16.5.1',
    words:
      'On Next.js 16.5.1, one kind of page has no such links. When a page throws or calls `notFound()` on the server with no Suspense boundary above it (a `loading` file adds one), the browser adds the stylesheets itself, in no fixed order',
  },
  {
    subject: 'a CSS Module can keep the @import there',
    words: "A CSS Module that opens with the `@import` still keeps Nave's order there.",
  },
  {
    subject: 'a plain stylesheet needs the order statement itself there',
    words: 'so open a plain one with the order statement itself',
  },
]

const CORE_REMOVED: readonly Removed[] = [
  {
    subject: 'the first import comes first on every route',
    pattern: /comes first on every route/iu,
    sentence: 'So the first import of the root layout comes first on every route.',
  },
  {
    subject: 'the @import form holds wherever Next.js puts the stylesheet',
    pattern: /before its own,? wherever/iu,
    sentence: "It registers Nave's seven layers before its own, wherever Next.js puts it.",
  },
]

/**
 * The advice nobody measured: to import the layers in a `global-error` file.
 */
const GLOBAL_ERROR_ADVICE: Removed = {
  subject: 'import the layers in global-error',
  pattern: /`@navecss\/core\/layers`[^.]*\b(?:in|of) (?:your |a |the )?`?global-error/iu,
  sentence: 'Import `@navecss/core/layers` first in your `global-error` file too.',
}

/**
 * What the next change of the check states, and these documents do not yet.
 */
const NOT_YET: readonly Removed[] = [
  {
    subject: 'a build limited to some paths',
    pattern: /--debug-build-paths/u,
    sentence: 'A build limited with `--debug-build-paths` can leave every page out.',
  },
  {
    subject: 'a file that gives no route is named by default',
    pattern: /read no route|takes? no route/iu,
    sentence: 'It names each file from which it could read no route.',
  },
  {
    subject: 'a list in an unknown shape is named',
    pattern: /shape this package does not know/iu,
    sentence: 'It names a file whose list has a shape this package does not know.',
  },
]

describe('AC-layer-order-default-11: the READMEs state the rule, the fix and the judged documents', () => {
  it('AC-layer-order-default-11: prune’s README states each fact', () => {
    expect(missingFacts(prune, PRUNE_FACTS)).toEqual([])
  })

  it('AC-layer-order-default-11: core’s README states each fact', () => {
    expect(missingFacts(core, CORE_FACTS)).toEqual([])
  })

  it('AC-layer-order-default-11: neither README makes a statement the change removes, tells the reader to import the layers in global-error, or states what the next change adds', () => {
    const all = [...REMOVED, ...CORE_REMOVED, GLOBAL_ERROR_ADVICE, ...NOT_YET]

    expect(statedAgain(prune, all)).toEqual([])
    expect(statedAgain(core, all)).toEqual([])
  })

  it('AC-layer-order-default-11: control, removing any one fact, or putting any one statement back, is found', () => {
    for (const [text, facts] of [
      [prune, PRUNE_FACTS],
      [core, CORE_FACTS],
    ] as const) {
      for (const fact of facts) {
        expect(missingFacts(without(text, fact), facts), fact.subject).toContain(fact.subject)
      }
    }
    const all = [...REMOVED, ...CORE_REMOVED, GLOBAL_ERROR_ADVICE, ...NOT_YET]
    for (const { subject, sentence } of all) {
      expect(statedAgain(`${core} ${sentence}`, all), subject).toContain(subject)
    }
  })
})

describe('AC-layer-order-default-11: ADR 0003 gains a dated correction and keeps every earlier line', () => {
  const adr = readFileSync(
    path.join(REPO_ROOT, 'docs/04-adr/0003-layer-cascade-contract.md'),
    'utf8',
  )
  const EARLIER = 'The first two sentences of the bullet above stay true.\n'
  const FACTS: readonly Fact[] = [
    {
      subject: 'the exception: a page that fails on the server on Next.js 16.5.1',
      words:
        'On 16.5.1, when a page throws or calls `notFound()` on the server with no Suspense boundary above it, Next.js serves no stylesheet links and the browser adds the stylesheets in no fixed order.',
    },
    {
      subject: 'a plain stylesheet that opens with the @import can fail there',
      words:
        'A plain stylesheet that opens with the `@import` can then register its own layers ahead of the seven names',
    },
    {
      subject: 'the statement itself, or a CSS Module, holds',
      words:
        'One that opens with the statement itself, or a CSS Module that opens with the `@import`, kept the order',
    },
  ]
  const correctionIn = (text: string): string =>
    (text.split(EARLIER)[1] ?? '').split(/\n(?=- |## )/u, 1)[0] ?? ''

  it('AC-layer-order-default-11: the bullet follows the last line of the correction before it, is dated and states each fact', () => {
    expect(adr.split(EARLIER)).toHaveLength(2)
    expect(correctionIn(adr)).toMatch(/^- \*\*Correction \(\d{4}-\d{2}-\d{2}\):\*\* /u)
    expect(missingFacts(correctionIn(adr), FACTS)).toEqual([])
  })

  it('AC-layer-order-default-11: control, a correction without any one fact is found', () => {
    for (const fact of FACTS) {
      const copy = without(correctionIn(adr), fact)
      expect(missingFacts(copy, FACTS), fact.subject).toEqual([fact.subject])
    }
  })
})

interface Changeset {
  readonly bumps: Readonly<Record<string, string>>
  readonly text: string
}

/**
 * A changeset of the change, or, once a release has consumed it, the entry it wrote in the
 * package's changelog: its text, and the bump of each package it names.
 */
function changesetOf(pending: string, directory: string, name: string, opens: string): Changeset {
  const file = path.join(REPO_ROOT, pending)
  const changelog = path.join(directory, 'CHANGELOG.md')
  const text = flat(shippedChangesetProse(file, changelog, opens))
  if (existsSync(file)) {
    const front = /^---\n([\s\S]*?)\n---\n/u.exec(readFileSync(file, 'utf8'))?.[1] ?? ''
    const bumps = front.matchAll(/^'(.+)': (\w+)$/gmu).map((match) => [match[1]!, match[2]!])
    return { bumps: Object.fromEntries(bumps) as Record<string, string>, text }
  }
  const kind = changelogEntries(readFileSync(changelog, 'utf8')).find((entry) =>
    entry.text.startsWith(opens),
  )?.kind
  return { bumps: { [name]: kind?.replace(' Changes', '').toLowerCase() ?? 'none' }, text }
}

const pruneChangeset = (): Changeset =>
  changesetOf(
    '.changeset/layer-order-judged-prune.md',
    PACKAGE_DIR,
    '@navecss/prune',
    'The `next build` layer order check now judges App Router routes that have a stylesheet in a',
  )
const coreChangeset = (): Changeset =>
  changesetOf(
    '.changeset/layer-order-judged-core.md',
    CORE_DIR,
    '@navecss/core',
    'The README\'s "Layer order on Next.js" no longer says that its recipe holds wherever Next.js puts a',
  )

const PRUNE_CHANGES: readonly Fact[] = [
  {
    subject:
      'a build that passed with the warning can stop, on the inversion that already stopped others',
    words:
      "A build that passed with that warning can now stop, but only when a layout or the page registers one of Nave's layers before Nave's order. It is the inversion that already stopped other routes",
  },
  {
    subject: 'a condition that is false in the browser still counts',
    words: 'a `@layer` under a condition that is false in the browser still counts',
  },
  {
    subject:
      'a route can be newly listed, for a stylesheet shared with a nested layout or the page',
    words:
      'A stylesheet that a `template`, boundary or slot shares with a nested layout or the page is no longer skipped. So a route that passed in silence can now be warned about',
  },
  {
    subject: 'a route that stopped can now be warned about',
    words: 'a route that stopped can now be warned about instead',
  },
  {
    subject: 'a slot’s page is judged with the page it is shown beside',
    words:
      "A parallel-route slot's page is now judged together with the page it is shown beside, when both have the same URL.",
  },
  {
    subject: 'a build that stopped on the slot’s own order now warns and names the slot',
    words:
      "When the slot's own stylesheet is what is out of order, a build that stopped now warns and names the slot, even where that order is wrong.",
  },
]

const CORE_CHANGES: readonly Fact[] = [
  { subject: 'the README only', words: 'No code changed.' },
  {
    subject: 'the exception of a page that fails on the server',
    words:
      'On Next.js 16.5.1, a page that throws or calls `notFound()` on the server with no Suspense boundary above it has no such links',
  },
  {
    subject: 'the exception of a file above the root layout',
    words: 'a file above the root layout, such as `app/template`',
  },
]

describe('AC-layer-order-default-12: a prune minor that says what can newly stop or be listed, and a core patch', () => {
  it('AC-layer-order-default-12: one bumps prune minor and one core patch, and neither anything else', () => {
    expect(pruneChangeset().bumps).toEqual({ '@navecss/prune': 'minor' })
    expect(coreChangeset().bumps).toEqual({ '@navecss/core': 'patch' })
  })

  it('AC-layer-order-default-12: prune’s states each change, and never that the layers must be out of order in the browser', () => {
    const { text } = pruneChangeset()

    expect(missingFacts(text, PRUNE_CHANGES)).toEqual([])
    expect(text).not.toMatch(/out of order in the browser/iu)
    expect(statedAgain(text)).toEqual([])
  })

  it('AC-layer-order-default-12: core’s names the README only, with both exceptions', () => {
    expect(missingFacts(coreChangeset().text, CORE_CHANGES)).toEqual([])
  })

  it('AC-layer-order-default-12: prune’s peer on core is the workspace range, not one written by hand', () => {
    const manifest = JSON.parse(readFileSync(path.join(PACKAGE_DIR, 'package.json'), 'utf8')) as {
      peerDependencies: Record<string, string>
    }

    expect(manifest.peerDependencies['@navecss/core']).toBe('workspace:^')
  })

  it('AC-layer-order-default-12: control, a changeset without any one of its facts is found', () => {
    for (const [text, facts] of [
      [pruneChangeset().text, PRUNE_CHANGES],
      [coreChangeset().text, CORE_CHANGES],
    ] as const) {
      for (const fact of facts) {
        expect(missingFacts(without(text, fact), facts), fact.subject).toEqual([fact.subject])
      }
    }
  })
})

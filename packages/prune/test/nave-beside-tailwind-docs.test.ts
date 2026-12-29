/**
 * AC-nave-beside-tailwind-08: what the READMEs and the changesets say of Nave's PostCSS plugins
 * beside Tailwind CSS 4's. Each fact has a control: a scratch copy without it is reported by name.
 */
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Changeset } from './helpers/layer-order-changeset.ts'
import type { Fact } from './helpers/layer-order-placed-docs.ts'

import { shippedChangesetProse } from '../../core/test/helpers/released-changeset.ts'
import { changesetOf } from './helpers/layer-order-changeset.ts'
import { flat, missingFacts, without } from './helpers/layer-order-placed-docs.ts'
import {
  brokenAnchors,
  headingsOf,
  PACKAGE_DIR,
  readmeOf,
  REPO_ROOT,
  sectionOf,
} from './support/readme.ts'

const CORE_DIR = path.join(REPO_ROOT, 'packages/core')
const TITLE = 'Tailwind CSS 4'

/**
 * The text under a heading of a README, on one line. Empty when there is no such heading.
 */
function section(directory: string, title: string): string {
  const readme = readmeOf(directory)
  return flat(sectionOf(readme, headingsOf(readme), title))
}

const LINK: readonly Fact[] = [
  { subject: 'a link to the section', words: '[Tailwind CSS 4](#tailwind-css-4)' },
]

const IN_CORE: readonly Fact[] = [
  { subject: 'the plugin order', words: "List Nave's plugin before Tailwind's:" },
  {
    subject: 'the plugin order, as a config',
    words: "'@navecss/core/postcss': {}, '@tailwindcss/postcss': {},",
  },
  {
    subject: 'the whole layer order',
    words:
      "@layer theme, base, tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, utilities, overrides; @import 'tailwindcss';",
  },
  {
    subject: 'Tailwind’s stylesheet is imported first',
    words: 'Import it first in your root layout, ahead of every other stylesheet',
  },
  {
    subject: '@navecss/core is imported from code',
    words: "Import `@navecss/core` from your code, as here, and not from Tailwind's stylesheet",
  },
  {
    subject: 'a file Tailwind’s stylesheet imports loses its directives',
    words:
      "**A file that Tailwind's stylesheet `@import`s.** Tailwind reads the file itself and removes each `@nave` in it",
  },
  {
    subject: 'neither the build nor the check says so',
    words:
      'neither the build nor [`navecss-core check`](#navecss-core-check) says so. Import the file from your code instead.',
  },
  {
    subject: 'a rule that holds another plugin’s at-rule',
    words: "**A rule that also holds another PostCSS plugin's at-rule,**",
  },
  {
    subject: 'an atom name another plugin fills in',
    words: '**An atom name that another PostCSS plugin fills in,** such as `@nave $name`.',
  },
  {
    subject: 'a removed directive is a problem under onUnknown',
    words: 'That is a problem under [`onUnknown`](#options): by default the build stops',
  },
  {
    subject: '.next is deleted under warn on webpack',
    words:
      "If you set `'warn'` and build with webpack, delete the `.next` folder after you correct the order.",
  },
]

const IN_PRUNE: readonly Fact[] = [
  { subject: 'the plugin order', words: "List this plugin before Tailwind's:" },
  {
    subject: 'the plugin order, as a config',
    words: "'@navecss/prune/postcss': {}, '@tailwindcss/postcss': {},",
  },
  {
    subject: '@navecss/core is imported from code',
    words:
      "Import from your code, not from Tailwind's stylesheet: - `@navecss/core`, because its styles can be lost there.",
  },
  {
    subject: 'so is any file that holds a directive',
    words: '- Any file that holds `@nave`, because Tailwind removes it there and nothing says so.',
  },
  {
    subject: 'listed last, the build stops and lists each one',
    words: 'By default `next build` then stops and lists each one.',
  },
  {
    subject: 'and next dev lists them in the terminal',
    words: '`next dev` lists them in its terminal',
  },
  {
    subject: '.next is deleted when the plugin list is in another file, on webpack',
    words:
      'If your PostCSS config takes its plugin list from another file and you build with webpack, delete the `.next` folder too.',
  },
]

const NOT_EXPANDED: readonly Fact[] = [
  {
    subject: 'a mixin’s directive and a variable name are not expanded',
    words:
      'This plugin does not expand a `@nave` that a mixin holds, or one whose atom name is a variable',
  },
  {
    subject: 'core’s plugin expands them, but not where Tailwind compiles',
    words: '`@navecss/core/postcss` does, except in a stylesheet that Tailwind CSS 4 compiles.',
  },
  {
    subject: 'one from a JavaScript mixin is left with nothing said',
    words:
      'One that comes from a mixin written in JavaScript reaches the browser as it is, and nothing says so.',
  },
  { subject: 'the check finds it', words: 'to find any that is left.' },
]

const OF_THE_ORDER: readonly Fact[] = [
  {
    subject: 'the order statement’s paragraph links the section',
    words: `With Tailwind CSS 4, open Tailwind's stylesheet with the whole order: ${LINK[0]!.words}`,
  },
  {
    subject: 'the setup links the section',
    words: `If the file already lists \`'@tailwindcss/postcss'\`, put this plugin above it: ${LINK[0]!.words}`,
  },
]

const LIGHTNING: readonly Fact[] = [
  {
    subject: 'Vite’s Lightning CSS option',
    words:
      "**Vite's `css.transformer: 'lightningcss'` option makes the PostCSS route fail with no error, with your PostCSS config still in place.**",
  },
]

/**
 * Each text with the facts it must state.
 */
const DOCUMENTS: readonly (readonly [string, string, readonly Fact[]])[] = [
  ['core, Tailwind CSS 4', section(CORE_DIR, TITLE), IN_CORE],
  ['core, Plugin order', section(CORE_DIR, 'Plugin order'), LINK],
  ['core, Next.js', section(CORE_DIR, 'Next.js'), LINK],
  ['core, Options', section(CORE_DIR, 'Options'), LINK],
  ['prune, Tailwind CSS 4', section(PACKAGE_DIR, TITLE), IN_PRUNE],
  ['prune, Setup', section(PACKAGE_DIR, 'Setup'), OF_THE_ORDER],
  ['prune, What it does', section(PACKAGE_DIR, 'What it does'), NOT_EXPANDED],
  ['root README', flat(readmeOf(REPO_ROOT)), LIGHTNING],
]

/**
 * What no README may say any more.
 */
const NO_LONGER_TRUE = [
  'Write no `@nave` in a stylesheet Tailwind compiles',
  'Tailwind removes the directive, and nothing says so',
  'removes `@nave` from the stylesheets it compiles',
  'is the one place the PostCSS route fails with no error',
]

const changesets = (): readonly [string, Changeset][] => [
  [
    '@navecss/core',
    changesetOf(shippedChangesetProse, {
      pending: '.changeset/nave-beside-tailwind-core.md',
      directory: CORE_DIR,
      name: '@navecss/core',
      opens: '`@nave` now works in a stylesheet that Tailwind CSS 4 compiles',
    }),
  ],
  [
    '@navecss/prune',
    changesetOf(shippedChangesetProse, {
      pending: '.changeset/nave-beside-tailwind-prune.md',
      directory: PACKAGE_DIR,
      name: '@navecss/prune',
      opens: "When Tailwind CSS 4's `@tailwindcss/postcss` is listed before",
    }),
  ],
]

describe('AC-nave-beside-tailwind-08: the documents say how the plugins sit beside Tailwind CSS 4’s', () => {
  it.each(DOCUMENTS)('AC-nave-beside-tailwind-08: %s states each fact', (_name, text, facts) => {
    expect(missingFacts(text, facts)).toEqual([])
  })

  it('AC-nave-beside-tailwind-08: control, a copy without any one fact is reported by name', () => {
    for (const [, text, facts] of DOCUMENTS)
      for (const fact of facts)
        expect(missingFacts(without(text, fact), facts), fact.subject).toEqual([fact.subject])
  })

  it('AC-nave-beside-tailwind-08: no README says what is no longer true, and every link in the two finds its heading', () => {
    for (const directory of [REPO_ROOT, CORE_DIR, PACKAGE_DIR]) {
      const readme = flat(readmeOf(directory))
      expect(NO_LONGER_TRUE.filter((words) => readme.includes(words))).toEqual([])
    }
    expect(brokenAnchors(readmeOf(CORE_DIR))).toEqual([])
    expect(brokenAnchors(readmeOf(PACKAGE_DIR))).toEqual([])
  })

  it('AC-nave-beside-tailwind-08: each package gets a minor that says a build can now stop, and only where', () => {
    for (const [name, { bumps, text }] of changesets()) {
      expect(bumps).toEqual({ [name]: 'minor' })
      expect(text).toContain('**A build that passed can now stop.**')
      expect(text).toContain('It stops only where a `@nave` was not being expanded')
    }
    const [, core] = changesets()[0]!
    expect(flat(core.text)).toContain('or in the rare case described after this list:')
  })
})

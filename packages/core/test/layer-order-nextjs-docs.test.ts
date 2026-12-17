/**
 * What the docs say about Nave's layer order on Next.js (AC-layer-order-guard-21, -22, -31). The
 * recipe lives once, in core's README under `### Layer order on Next.js`; the `@navecss/prune` and
 * `@navecss/base-ui` READMEs and the generated agent guide point at it. Each document is read as
 * text, and every pinned fact has a control: a scratch copy without it, or with a wrong claim
 * added, that the same check reports, naming the file.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { extractFences } from './doc-fences.ts'
import {
  layersStatement,
  layersStatementOf,
  orderStatementLine,
  readmeSection,
} from './helpers/astro-readme.ts'
import {
  DOC_PATHS,
  readRecipeDocs,
  RECIPE_ANCHOR,
  type RecipeDocs,
  recipeProblems,
} from './helpers/layer-order-docs.ts'
import {
  documentFence,
  documentStatement,
  fenceSyntaxError,
  inlineStatementsIn,
  isStyleFirstInHead,
  noErrorSentencesIn,
  RECIPE_HEADING,
  REPO_ROOT,
  trackedInlineStatements,
  trackedNoErrorSentences,
  VITE_HEADING,
} from './helpers/layer-order-fences.ts'
import {
  brokenAnchors,
  sectionOrEmpty,
  statementAboveImportSentences,
} from './helpers/layer-order-markdown.ts'
import { assertScalesLinearly, cpuMillisecondsPerCall } from './helpers/perf-scaling.ts'

/**
 * How many sentences of `text` suggest writing the order statement above an `@import`.
 */
const aboveImportCount = (text: string): number => statementAboveImportSentences(text).length

/**
 * Asserts that `read` takes time in line with the text: reading about 100 kilobytes of `unit`
 * repeated costs less than 8 times reading about 25 (see `assertScalesLinearly`: about 4 for a
 * reader in line with the text, up to 16 for one that rescans the rest of the text from every
 * repeat). Each size is timed in the process's CPU time, by its fastest run, so the time a busy
 * machine spends on other work is not counted as the reader's.
 */
const assertReadsLinearly = (read: (text: string) => unknown, unit: string): Promise<unknown> =>
  assertScalesLinearly(
    (copies) => {
      const text = unit.repeat(copies)
      return cpuMillisecondsPerCall(() => {
        read(text)
      })
    },
    Math.ceil(25_000 / unit.length),
  )

const readInline = (text: string): unknown => inlineStatementsIn('scratch.md', text)

const docs = readRecipeDocs()

/**
 * `text` with its one occurrence of `from` replaced. Throws when `from` is not there exactly once,
 * so a control that changes nothing fails instead of passing as the unchanged document does.
 */
function swapOnce(text: string, from: string, to: string): string {
  const count = text.split(from).length - 1
  if (count !== 1) throw new Error(`expected "${from}" once, found it ${count} times`)
  return text.replace(from, () => to)
}

/**
 * The problems of the documents with one of them replaced by `change` applied to it.
 */
function problemsWith(name: keyof RecipeDocs, change: (text: string) => string): string[] {
  return recipeProblems({ ...docs, [name]: change(docs[name]) })
}

/**
 * The sentence of the recipe, as written, that holds every one of `nouns`.
 */
function recipeSentence(...nouns: string[]): string {
  const section = readmeSection(RECIPE_HEADING, docs.coreReadme)
  const found = section
    .split(/(?<=[.:])\s+/)
    .filter((sentence) => nouns.every((noun) => sentence.includes(noun)))
  if (found.length !== 1) throw new Error(`${found.length} sentences hold ${nouns.join(', ')}`)
  return found[0]!
}

/**
 * The problems of core's README with `addition` written as the recipe's first paragraph.
 */
function problemsWithRecipeOpening(addition: string): string[] {
  return problemsWith('coreReadme', (text) =>
    swapOnce(text, `${RECIPE_HEADING}\n`, `${RECIPE_HEADING}\n\n${addition}\n`),
  )
}

/**
 * The problems of the documents when `name` neither names the root layout nor links the recipe:
 * either one alone still points at it.
 */
function problemsWithoutPointer(name: keyof RecipeDocs): string[] {
  return problemsWith(name, (text) =>
    text.replaceAll(/root\s+layout/g, 'entry').replaceAll(`#${RECIPE_ANCHOR}`, ''),
  )
}

describe('AC-layer-order-guard-21: the Next.js recipe lives once, in core’s README', () => {
  it('core’s README, prune’s, base-ui’s and the agent guide say what the recipe needs', () => {
    expect(recipeProblems(docs)).toEqual([])
  })

  it('every in-page link of core’s and prune’s READMEs resolves to a heading', () => {
    expect(brokenAnchors(docs.coreReadme)).toEqual([])
    expect(brokenAnchors(docs.pruneReadme)).toEqual([])
    // Control: a link to a heading the README does not have is reported.
    expect(brokenAnchors(`${docs.coreReadme}\n[gone](#no-such-heading)\n`)).toEqual([
      'no-such-heading',
    ])
  })

  it('control: a link to a repeated heading resolves by its numbered anchor, and only by it', () => {
    const repeated = '## Use\n\n## Use\n\n[first](#use) [second](#use-1) [third](#use-2)\n'

    expect(brokenAnchors(repeated)).toEqual(['use-2'])
  })

  it('control: a heading line inside a fenced block opens no section and closes no fence', () => {
    const fenced = '```md\n## Setup\n~~~\n```\n\n[setup](#setup)\n'

    expect(sectionOrEmpty('## Setup', fenced)).toBe('')
    expect(brokenAnchors(fenced)).toEqual(['setup'])
    expect(sectionOrEmpty('## Setup', `${fenced}\n## Setup\n\nText.\n`)).toBe('## Setup\n\nText.')
  })

  it('control: a root layout fence whose first import is some other stylesheet is reported', () => {
    const other = problemsWith('coreReadme', (text) =>
      text.replaceAll(
        "// app/layout.tsx\nimport './app.css'",
        "// app/layout.tsx\nimport './theme.css'",
      ),
    )

    expect(other).toEqual([
      `${DOC_PATHS.coreReadme}: no root layout fence whose first import is the stylesheet, a component after it`,
    ])
  })

  it('control: a fence that does not parse is reported, a CSS one and a TSX one', () => {
    expect(
      fenceSyntaxError({ body: '@layer a { .x { color: red }', doc: 'x', lang: 'css' }),
    ).toMatch(/Unclosed block/)
    expect(
      fenceSyntaxError({
        body: 'export default function A() { return <div> }',
        doc: 'x',
        lang: 'tsx',
      }),
    ).toEqual(expect.any(String))
    expect(fenceSyntaxError(documentFence(docs.coreReadme))).toBeUndefined()
  })

  it('control (a): the inline recipe stated for the App Router is reported', () => {
    const stated = problemsWith('coreReadme', (text) =>
      swapOnce(
        text,
        `${RECIPE_HEADING}\n`,
        `${RECIPE_HEADING}\n\nOn the App Router, put the order statement in an inline \`<style>\`, first in \`<head>\`.\n`,
      ),
    )

    expect(stated).toEqual([
      `${DOC_PATHS.coreReadme}: recommends an inline or precedence <style> on the App Router`,
    ])
  })

  it('control (b): the claim that Next.js puts its stylesheets ahead of every other child is reported', () => {
    const claimed = problemsWith('coreReadme', (text) =>
      swapOnce(
        text,
        'ahead of everything your layout writes into',
        'ahead of every other child of',
      ),
    )

    expect(claimed).toEqual([
      `${DOC_PATHS.coreReadme}: does not give the reason: Next.js places its stylesheets ahead of everything the layout writes into <head>`,
      `${DOC_PATHS.coreReadme}: claims Next.js places its stylesheets ahead of "every other child"`,
    ])
  })

  it('control (b2): the same claim broken across two lines is reported', () => {
    expect(
      problemsWithRecipeOpening(
        'Next.js places its stylesheets ahead of every other\nchild of `<head>`.',
      ),
    ).toEqual([
      `${DOC_PATHS.coreReadme}: claims Next.js places its stylesheets ahead of "every other child"`,
    ])
  })

  it('a code sample with "every other" and "child" on adjacent lines is not the claim', () => {
    expect(problemsWithRecipeOpening('```text\nevery other\nchild\n```\n\nA sample.')).toEqual([])
  })

  it('control (c): a second copy of the recipe in prune’s README is reported, fence by fence', () => {
    const section = readmeSection(RECIPE_HEADING, docs.coreReadme)
    const copied = (matching: string): string[] => {
      const fence = extractFences('README.md', section).find((f) => f.body.includes(matching))!
      return problemsWith(
        'pruneReadme',
        (text) => `${text}\n\`\`\`${fence.lang}\n${fence.body}\n\`\`\`\n`,
      )
    }

    expect(copied('pages/_document')).toEqual([
      `${DOC_PATHS.pruneReadme}: holds a second copy of the recipe: a _document fence`,
    ])
    expect(copied('card.module.css')).toEqual([
      `${DOC_PATHS.pruneReadme}: holds a second copy of the recipe: a restating @import fence`,
    ])
    expect(copied('<link rel="stylesheet"')).toEqual([
      `${DOC_PATHS.pruneReadme}: holds a second copy of the recipe: a <link> fence`,
    ])
  })

  it('control (d): Setup’s "with no error" sentence, restored, is reported', () => {
    const restored = problemsWith('coreReadme', (text) =>
      swapOnce(
        text,
        'and the order inverts. The browser reports nothing.',
        'and the order inverts with no error.',
      ),
    )

    expect(restored).toEqual([
      `${DOC_PATHS.coreReadme}: Setup does not say the browser reports nothing`,
      `${DOC_PATHS.coreReadme}: still says the order inverts with no error, outside the Astro subsection`,
    ])
  })

  it('control (e): the <link> sentence, removed, is reported, in core’s README and in prune’s', () => {
    const fromCore = problemsWith('coreReadme', (text) =>
      swapOnce(
        text,
        recipeSentence('`<link>`', 'never', '`@import`'),
        'Another site’s stylesheet:',
      ),
    )
    const fromPrune = problemsWith('pruneReadme', (text) =>
      swapOnce(
        text,
        'with a `<link>` in the root\nlayout, never with an `@import` in your CSS',
        'some other way',
      ),
    )

    expect(fromCore).toEqual([
      `${DOC_PATHS.coreReadme}: does not say to load another site’s stylesheet with a <link> in the root layout, never an @import`,
    ])
    expect(fromPrune).toEqual([
      `${DOC_PATHS.pruneReadme}: does not state the <link> rule in the paragraph that links the recipe`,
    ])
  })

  it('control (e2): the <link> sentence reversed, an @import before the never, is reported in core’s README', () => {
    const reversed = problemsWith('coreReadme', (text) =>
      swapOnce(
        text,
        'with a `<link>` in your root\nlayout, never with an `@import` in your CSS',
        'with an `@import` in your CSS,\nnever with a `<link>` in your root layout',
      ),
    )

    expect(reversed).toEqual([
      `${DOC_PATHS.coreReadme}: does not say to load another site’s stylesheet with a <link> in the root layout, never an @import`,
    ])
  })

  it('control (e3): the <link> sentence reversed is reported in prune’s README', () => {
    const reversed = problemsWith('pruneReadme', (text) =>
      swapOnce(
        text,
        'with a `<link>` in the root\nlayout, never with an `@import` in your CSS',
        'with an `@import` in your CSS, never with a `<link>` in the root\nlayout',
      ),
    )

    expect(reversed).toEqual([
      `${DOC_PATHS.pruneReadme}: does not state the <link> rule in the paragraph that links the recipe`,
    ])
  })

  it('control (e4): a component named before the first import of the root layout is reported', () => {
    const reversed = problemsWith('coreReadme', (text) =>
      swapOnce(
        text,
        "make Nave's order the first import of your root layout, ahead of any\ncomponent",
        "make any component the first import of your root layout, and Nave's order the last",
      ),
    )

    expect(reversed).toEqual([
      `${DOC_PATHS.coreReadme}: does not say to import the stylesheet first in the root layout, before a component`,
    ])
  })

  it('control (e5): Turbopack named after the @import it moves back above is reported', () => {
    const reversed = problemsWith('coreReadme', (text) =>
      swapOnce(
        text,
        'Turbopack moves the `@import`\nback above it',
        'Back above it, the `@import` moves Turbopack',
      ),
    )

    expect(reversed).toEqual([
      `${DOC_PATHS.coreReadme}: does not say Turbopack moves the @import back above the statement`,
    ])
  })

  it('control (f): a suggestion to write the statement above an external @import is reported', () => {
    const reported = [
      `${DOC_PATHS.coreReadme}: suggests writing the order statement or the layers entry above an @import`,
    ]

    expect(
      problemsWithRecipeOpening(
        'Write the order statement above the `@import` of the font stylesheet.',
      ),
    ).toEqual(reported)
    expect(
      problemsWithRecipeOpening(
        'Keep `@navecss/core/layers` ahead of the `@import` of the font stylesheet.',
      ),
    ).toEqual(reported)
  })

  it('control (f2): the order statement above an @import is found whatever verb leads to it', () => {
    const sentences = (text: string): number => statementAboveImportSentences(text).length

    expect(sentences('Move the order statement above the `@import` of the font stylesheet.')).toBe(
      1,
    )
    expect(sentences('Write the order statement above the `@import`, and do not forget it.')).toBe(
      1,
    )
    // What the recipe itself says about it is not a suggestion.
    expect(sentences('Writing the order statement above the `@import` does not help either.')).toBe(
      0,
    )
    expect(sentences('Do not write the order statement above the `@import`.')).toBe(0)
    expect(sentences('Next.js can move that `@import` above Nave’s layers.')).toBe(0)
    expect(statementAboveImportSentences(docs.coreReadme)).toEqual([])
    expect(statementAboveImportSentences(docs.pruneReadme)).toEqual([])
  })

  it('control (f2b): a negation in an earlier clause does not undo the instruction, and a warning that it cannot help is not one', () => {
    expect(
      aboveImportCount(
        'Next.js does not sort them, so write the order statement above the `@import`.',
      ),
    ).toBe(1)
    expect(aboveImportCount('Move the order statement above the `@import`.')).toBe(1)
    expect(aboveImportCount('You cannot put the order statement above the `@import`.')).toBe(0)
    expect(aboveImportCount('Writing the order statement above the `@import` doesn’t help.')).toBe(
      0,
    )
    expect(aboveImportCount("Writing the order statement above the `@import` doesn't help.")).toBe(
      0,
    )
    expect(aboveImportCount('Putting the order statement above the `@import` is no help.')).toBe(0)
    expect(aboveImportCount('Writing the order statement above the `@import` has no effect.')).toBe(
      0,
    )
    expect(aboveImportCount('Writing the order statement above the `@import` does nothing.')).toBe(
      0,
    )
  })

  it('control (f2c): a bare "no" after the @import does not exempt an instruction', () => {
    expect(aboveImportCount('Put the order statement above the `@import` no matter what.')).toBe(1)
    expect(aboveImportCount('Putting the order statement above the `@import` is no help.')).toBe(0)
    expect(aboveImportCount('Putting the order statement above the `@import` has no use.')).toBe(0)
  })

  it('control (f2d): a lawful sentence with "and" in it keeps its negation', () => {
    expect(
      aboveImportCount("Don't put the style and the order statement above the `@import`."),
    ).toBe(0)
  })

  it('control (f2e): "not only" is an instruction, not a negation', () => {
    expect(
      aboveImportCount('Not only put the order statement above the `@import`, put it first.'),
    ).toBe(1)
    expect(aboveImportCount('Do not put the order statement above the `@import`.')).toBe(0)
  })

  it('control (f3b): reading cost grows in line with the text on a line with no @import', async () => {
    await expect(
      assertReadsLinearly(
        statementAboveImportSentences,
        'the order statement above the layers entry ',
      ),
    ).resolves.toBeDefined()
  })

  it('control (f3): a hundred kilobytes on one line with no @import is read in well under a second', () => {
    const line = `${'the order statement above the layers entry '.repeat(2500)}.`
    const start = performance.now()

    expect(statementAboveImportSentences(line)).toEqual([])
    expect(performance.now() - start).toBeLessThan(1000)
  })

  it('control: the Next.js section of Setup without its link to the recipe is reported', () => {
    const unlinked = problemsWith('coreReadme', (text) =>
      swapOnce(
        text,
        "Keep Nave's layer order as [Layer order on Next.js](#layer-order-on-nextjs) says.\n\n",
        '',
      ),
    )

    expect(unlinked).toEqual([
      `${DOC_PATHS.coreReadme}: the "#### Next.js" section does not link #${RECIPE_ANCHOR}`,
    ])
  })

  it('control: a document that stops pointing at the recipe is reported by its path', () => {
    expect(problemsWithoutPointer('baseUiReadme')).toEqual([
      `${DOC_PATHS.baseUiReadme}: "The stylesheet" neither names the root layout on Next.js nor links the recipe`,
    ])
    expect(problemsWithoutPointer('agentGuide')).toEqual([
      `${DOC_PATHS.agentGuide}: Layers neither names the root layout on Next.js nor links the recipe`,
    ])
  })

  it('no tracked Markdown file, nor the guide’s generator nor layers.css, says the order inverts "with no error", bar the Astro subsection', () => {
    // Astro's pages are written by Astro, so nothing reports an inversion there: its one stays.
    expect(trackedNoErrorSentences()).toEqual({ [DOC_PATHS.coreReadme]: 1 })
    expect(readmeSection('#### Astro', docs.coreReadme)).toMatch(/inverts with no error/)
  })

  it('control: a sentence wrapped in a blockquote still counts', () => {
    expect(noErrorSentencesIn({ 'docs/quote.md': '> the order inverts with no\n> error' })).toEqual(
      { 'docs/quote.md': 1 },
    )
  })

  it('control: a scratch set with a document that says the order inverts "with no error" reports it', () => {
    expect(
      noErrorSentencesIn({
        'docs/setup.md': 'A late import makes the order inverts\nwith no error.',
        'docs/fine.md': 'The browser reports nothing.',
      }),
    ).toEqual({ 'docs/setup.md': 1 })
  })
})

describe('AC-layer-order-guard-22: the only inline order statements in the docs are the ones that work', () => {
  it('the tracked Markdown files hold three: the Pages Router’s _document, the Vite page’s and Astro’s', () => {
    expect(trackedInlineStatements()).toEqual([
      { file: DOC_PATHS.coreReadme, heading: RECIPE_HEADING, isAppRouter: false },
      { file: DOC_PATHS.coreReadme, heading: VITE_HEADING, isAppRouter: false },
      { file: DOC_PATHS.coreReadme, heading: '#### Astro', isAppRouter: false },
    ])
  })

  it('control: an App Router fence with a precedence style, or an inline one in a layout, is found', () => {
    const statement = layersStatement()
    const precedence = [
      '### Scratch',
      '',
      '```tsx',
      '// app/layout.tsx',
      `<style href="nave-order" precedence="first">{'${statement}'}</style>`,
      '```',
    ].join('\n')
    const inline = precedence.replace(' href="nave-order" precedence="first"', '')

    expect(inlineStatementsIn('scratch.md', precedence)).toEqual([
      { file: 'scratch.md', heading: '### Scratch', isAppRouter: true },
    ])
    expect(inlineStatementsIn('scratch.md', inline)).toEqual([
      { file: 'scratch.md', heading: '### Scratch', isAppRouter: true },
    ])
    // A self-closing `<style>` carrying the statement as its content is an element too.
    expect(
      inlineStatementsIn(
        'scratch.md',
        [
          '### Scratch',
          '',
          '```tsx',
          '// app/layout.tsx',
          "<style dangerouslySetInnerHTML={{ __html: '@layer tokens.defaults, reset;' }} />",
          '```',
        ].join('\n'),
      ),
    ).toEqual([{ file: 'scratch.md', heading: '### Scratch', isAppRouter: true }])
    // A `<style>` named in a sentence is not an element, and a rule is not an order statement.
    expect(
      inlineStatementsIn(
        'scratch.md',
        'An inline `<style>` here.\n\n<style>@layer a { b { c: d } }</style>',
      ),
    ).toEqual([])
  })
  it('control: a ">" inside a quoted attribute value does not hide a precedence attribute', () => {
    const markdown = [
      '### Scratch',
      '',
      '```tsx',
      `<style data-x="a>b" precedence="high">{'@layer tokens.defaults, reset;'}</style>`,
      '```',
    ].join('\n')

    expect(inlineStatementsIn('scratch.md', markdown)).toEqual([
      { file: 'scratch.md', heading: '### Scratch', isAppRouter: true },
    ])
  })

  it('control: a self-closing style followed later by a closing tag is one element, not two', () => {
    const markdown = [
      '### Scratch',
      '',
      '```tsx',
      "<style dangerouslySetInnerHTML={{ __html: '@layer a, b;' }} />",
      '```',
      '',
      '@layer c, d; is written here.',
      '</style>',
    ].join('\n')

    expect(inlineStatementsIn('scratch.md', markdown)).toHaveLength(1)
  })

  it('a closed style whose CSS holds "/>" is one element, not two', () => {
    expect(inlineStatementsIn('scratch.md', '<style>@layer a, b; /* x /> */</style>')).toEqual([
      { file: 'scratch.md', heading: '', isAppRouter: false },
    ])
  })

  it('control: a self-closing style carrying the statement in an attribute is still one element', () => {
    expect(
      inlineStatementsIn(
        'scratch.md',
        `<style dangerouslySetInnerHTML={{ __html: '@layer a, b;' }} data-x="a/>b" />`,
      ),
    ).toEqual([{ file: 'scratch.md', heading: '', isAppRouter: false }])
  })

  it('a "<style" inside a quoted attribute value does not hide the tag around it', () => {
    expect(
      inlineStatementsIn(
        'scratch.md',
        '<style precedence="x" data-note="<style">@layer a, b;</style>',
      ),
    ).toEqual([{ file: 'scratch.md', heading: '', isAppRouter: true }])
  })

  it('control: an unquoted "<style" still ends the tag before it, so a tag named in prose never closes', () => {
    expect(
      inlineStatementsIn('scratch.md', '<style precedence <style>@layer a, b;</style>'),
    ).toEqual([{ file: 'scratch.md', heading: '', isAppRouter: false }])
  })

  it('control: reading an unclosed style tag with an unbalanced quote grows in line with the text', async () => {
    await expect(assertReadsLinearly(readInline, '<style data-x="')).resolves.toBeDefined()
  })

  it('control: reading an unclosed style tag repeated grows in line with the text', async () => {
    await expect(assertReadsLinearly(readInline, '<style ')).resolves.toBeDefined()
  })

  it('control: a "# " line inside a fence is not the heading an element sits under', () => {
    const markdown = [
      '### Real',
      '',
      '```sh',
      '# a comment, not a heading',
      '```',
      '',
      '<style>@layer a, b;</style>',
    ].join('\n')

    expect(inlineStatementsIn('scratch.md', markdown)).toEqual([
      { file: 'scratch.md', heading: '### Real', isAppRouter: false },
    ])
  })
})

describe('AC-layer-order-guard-31: the _document fence’s order statement is the one @navecss/core/layers ships', () => {
  it('equals layers.css with its comments removed and its surrounding whitespace trimmed', () => {
    expect(documentStatement(docs.coreReadme)).toBe(layersStatement())
  })

  it('is the first element of <Head> in the fence', () => {
    const body = documentFence(docs.coreReadme).body

    expect(body).toContain('<Head>')
    expect(isStyleFirstInHead(body, documentStatement(docs.coreReadme))).toBe(true)
  })

  it('control: a fence with another element ahead of the <style> in <Head> is reported', () => {
    const body = swapOnce(
      documentFence(docs.coreReadme).body,
      '<style>',
      '<meta charSet="utf-8" />\n<style>',
    )

    expect(isStyleFirstInHead(body, documentStatement(docs.coreReadme))).toBe(false)
  })

  it('control: a copy of layers.css with two layer names swapped reports a difference', () => {
    const css = readFileSync(path.join(REPO_ROOT, 'packages/core/src/layers.css'), 'utf8')
    const swapped = css.replace(
      'tokens.defaults, tokens.presets',
      'tokens.presets, tokens.defaults',
    )

    expect(swapped).not.toBe(css)
    expect(documentStatement(docs.coreReadme)).not.toBe(layersStatementOf(swapped))
  })

  it('control: the Astro fence still equals it, so the copies agree', () => {
    const astro = orderStatementLine()
      .replace(/^<style is:inline>/, '')
      .replace(/<\/style>$/, '')

    expect(astro).toBe(documentStatement(docs.coreReadme))
  })
})

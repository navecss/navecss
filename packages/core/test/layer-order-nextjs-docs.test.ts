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
  noErrorSentences,
  RECIPE_HEADING,
  REPO_ROOT,
  trackedInlineStatements,
} from './helpers/layer-order-fences.ts'
import { brokenAnchors, sectionOrEmpty } from './helpers/layer-order-markdown.ts'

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

  it('control: a document that stops pointing at the recipe is reported by its path', () => {
    expect(problemsWithoutPointer('baseUiReadme')).toEqual([
      `${DOC_PATHS.baseUiReadme}: "The stylesheet" neither names the root layout on Next.js nor links the recipe`,
    ])
    expect(problemsWithoutPointer('agentGuide')).toEqual([
      `${DOC_PATHS.agentGuide}: Layers neither names the root layout on Next.js nor links the recipe`,
    ])
  })

  it('no shipped source says the order inverts "with no error", bar the Astro subsection', () => {
    const shipped = [
      'README.md',
      DOC_PATHS.coreReadme,
      DOC_PATHS.pruneReadme,
      DOC_PATHS.baseUiReadme,
      DOC_PATHS.agentGuide,
      'packages/core/scripts/generate-skill.ts',
      'packages/core/src/layers.css',
    ]

    // Astro's pages are written by Astro, so nothing reports an inversion there: its one stays.
    expect(noErrorSentences(shipped)).toEqual({ [DOC_PATHS.coreReadme]: 1 })
    expect(readmeSection('#### Astro', docs.coreReadme)).toMatch(/inverts with no error/)
  })
})

describe('AC-layer-order-guard-22: the only inline order statements in the docs are the ones that work', () => {
  it('the tracked Markdown files hold two: Astro’s, and the Pages Router’s _document', () => {
    expect(trackedInlineStatements()).toEqual([
      { file: DOC_PATHS.coreReadme, heading: RECIPE_HEADING, isAppRouter: false },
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
    // A `<style>` named in a sentence is not an element, and a rule is not an order statement.
    expect(
      inlineStatementsIn(
        'scratch.md',
        'An inline `<style>` here.\n\n<style>@layer a { b { c: d } }</style>',
      ),
    ).toEqual([])
  })
})

describe('AC-layer-order-guard-31: the _document fence’s order statement is the one @navecss/core/layers ships', () => {
  it('equals layers.css with its comments removed and its surrounding whitespace trimmed', () => {
    expect(documentStatement(docs.coreReadme)).toBe(layersStatement())
  })

  it('is the first element of <Head> in the fence', () => {
    const body = documentFence(docs.coreReadme).body
    const afterHead = body.slice(body.indexOf('<Head>') + '<Head>'.length)

    const first = afterHead.trimStart()

    expect(body).toContain('<Head>')
    expect(first.startsWith('<style>')).toBe(true)
    expect(first.split('</style>', 1)[0]).toContain(documentStatement(docs.coreReadme))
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

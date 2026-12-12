/**
 * The documents that say where Nave's order statement goes on Next.js, held to what the recipe
 * needs: core's README, the `@navecss/prune` and `@navecss/base-ui` READMEs and the generated
 * agent guide. Every problem opens with the path of the document it is in. Not a test file and
 * registers no tests.
 */
import {
  fencesIn,
  fenceSyntaxError,
  isDocumentFence,
  isImportFirstFence,
  isLinkInHeadFence,
  isRestateFence,
  LAYERS_IMPORT,
  readTracked,
  RECIPE_HEADING,
} from './layer-order-fences.ts'
import {
  brokenAnchors,
  hasSentence,
  hasSentenceInOrder,
  headingsWithSlug,
  inlineOnAppRouterSentences,
  sectionOrEmpty,
  statementAboveImportSentences,
} from './layer-order-markdown.ts'

export const RECIPE_ANCHOR = 'layer-order-on-nextjs'
const RECIPE_URL = `https://github.com/navecss/navecss/tree/main/packages/core#${RECIPE_ANCHOR}`

export interface RecipeDocs {
  readonly agentGuide: string
  readonly baseUiReadme: string
  readonly coreReadme: string
  readonly pruneReadme: string
}

/**
 * Where each document lives, from the repository root. A problem names its document by this path.
 */
export const DOC_PATHS: Readonly<Record<keyof RecipeDocs, string>> = {
  agentGuide: 'packages/core/skills/navecss/SKILL.md',
  baseUiReadme: 'packages/base-ui/README.md',
  coreReadme: 'packages/core/README.md',
  pruneReadme: 'packages/prune/README.md',
}

/**
 * The four documents as they are on disk.
 */
export function readRecipeDocs(): RecipeDocs {
  return {
    agentGuide: readTracked(DOC_PATHS.agentGuide),
    baseUiReadme: readTracked(DOC_PATHS.baseUiReadme),
    coreReadme: readTracked(DOC_PATHS.coreReadme),
    pruneReadme: readTracked(DOC_PATHS.pruneReadme),
  }
}

interface Fact {
  readonly holds: boolean
  readonly missing: string
}

const missingOf = (file: string, facts: readonly Fact[]): string[] =>
  facts.filter((fact) => !fact.holds).map((fact) => `${file}: ${fact.missing}`)

/**
 * What the recipe section must state about where the order statement goes: each rule, and the
 * fence that shows it.
 */
function placementFacts(section: string): Fact[] {
  const fences = fencesIn(section)
  return [
    {
      holds: fences.some((fence) => isImportFirstFence(fence)),
      missing: 'no root layout fence whose first import is the stylesheet, a component after it',
    },
    {
      holds: hasSentenceInOrder(section, 'first import', 'root layout', 'component'),
      missing: 'does not say to import the stylesheet first in the root layout, before a component',
    },
    {
      holds: fences.some((fence) => isLinkInHeadFence(fence)),
      missing: 'no root layout fence with a <link> to another site’s stylesheet inside <head>',
    },
    {
      holds: hasSentenceInOrder(section, '`<link>`', 'root layout', 'never', '`@import`'),
      missing:
        'does not say to load another site’s stylesheet with a <link> in the root layout, never an @import',
    },
    {
      holds:
        hasSentence(section, 'not', 'inline `<style>`', 'app router') &&
        hasSentence(section, 'nor', '`<style>`', '`precedence`'),
      missing: 'does not rule out an inline or precedence <style> on the App Router',
    },
    {
      holds: hasSentence(section, 'next.js', 'ahead of everything', 'layout', '`<head>`'),
      missing:
        'does not give the reason: Next.js places its stylesheets ahead of everything the layout writes into <head>',
    },
    {
      holds: !section.replaceAll(/\s+/g, ' ').toLowerCase().includes('every other child'),
      missing: 'claims Next.js places its stylesheets ahead of "every other child"',
    },
    {
      holds: inlineOnAppRouterSentences(section).length === 0,
      missing: 'recommends an inline or precedence <style> on the App Router',
    },
    {
      holds: fences.some((fence) => isRestateFence(fence) && fence.body.includes('.module.css')),
      missing: `no CSS Module fence opening with ${LAYERS_IMPORT}`,
    },
    {
      holds: hasSentence(section, `\`${LAYERS_IMPORT}\``, 'css modules'),
      missing: 'does not state the restate rule, CSS Modules included',
    },
    {
      holds: fences.some((fence) => isDocumentFence(fence)),
      missing: 'no pages/_document fence with the order statement in an inline <style> in <Head>',
    },
    {
      holds: hasSentence(section, 'pages router', 'inline `<style>`', '`pages/_document`'),
      missing: 'does not give the Pages Router its inline statement in pages/_document',
    },
  ]
}

/**
 * What the recipe section must state about an `@import` of another site's stylesheet, and that
 * each of its fences parses.
 */
function externalImportFacts(section: string): Fact[] {
  const brokenFences = fencesIn(section).flatMap((fence) => fenceSyntaxError(fence) ?? [])
  return [
    {
      holds: hasSentence(
        section,
        '`@import`',
        'above everything it bundles',
        '`@navecss/core/layers`',
        'order statement',
        'even when the root layout imports',
      ),
      missing:
        'does not say Next.js can move the @import above everything it bundles, the layers entry and the order statement included, even when the root layout imports the layers entry first',
    },
    {
      holds: hasSentence(section, 'splits', 'you do not choose'),
      missing:
        'does not say it depends on how Next.js splits the CSS, which the reader does not choose',
    },
    {
      holds: hasSentenceInOrder(section, 'turbopack', '`@import`', 'back above'),
      missing: 'does not say Turbopack moves the @import back above the statement',
    },
    {
      holds: hasSentence(section, 'webpack', 'below your rules', 'ignores', 'never loads'),
      missing:
        'does not say webpack moves the @import below the rules, where the browser ignores it and never loads the stylesheet',
    },
    {
      holds: statementAboveImportSentences(section).length === 0,
      missing: 'suggests writing the order statement or the layers entry above an @import',
    },
    {
      holds: brokenFences.length === 0,
      missing: `a fence of the recipe does not parse: ${brokenFences.join('; ')}`,
    },
  ]
}

/**
 * What core's README must say outside the recipe section: the one heading, and its Setup.
 */
function coreReadmeFacts(readme: string): Fact[] {
  // Setup's own paragraphs: the recipe is a subsection of it, with facts of its own.
  const setup = sectionOrEmpty('## Setup', readme).split('\n### ', 1)[0]!
  const outsideAstro = readme.replace(sectionOrEmpty('#### Astro', readme), '')
  const broken = brokenAnchors(readme)
  return [
    {
      holds: readme.split('\n').filter((line) => line === RECIPE_HEADING).length === 1,
      missing: `does not hold exactly one "${RECIPE_HEADING}" section`,
    },
    {
      holds:
        headingsWithSlug(readme, RECIPE_ANCHOR) === 1 && headingsWithSlug(readme, 'nextjs') === 1,
      missing: `#${RECIPE_ANCHOR} and #nextjs do not each resolve to exactly one heading`,
    },
    {
      holds: hasSentence(setup, 'next.js', 'root layout') && setup.includes(`(#${RECIPE_ANCHOR})`),
      missing: 'Setup does not name the root layout on Next.js with a link to the recipe',
    },
    {
      holds: sectionOrEmpty('#### Next.js', readme).includes(`](#${RECIPE_ANCHOR})`),
      missing: `the "#### Next.js" section does not link #${RECIPE_ANCHOR}`,
    },
    {
      holds: hasSentence(setup, 'the browser reports nothing'),
      missing: 'Setup does not say the browser reports nothing',
    },
    {
      holds: hasSentence(setup, 'keep', '`@import`', 'another site', 'out of'),
      missing: 'Setup does not say to keep another site’s @import out of the CSS',
    },
    {
      holds: !/inverts\s+with\s+no\s+error/.test(outsideAstro),
      missing: 'still says the order inverts with no error, outside the Astro subsection',
    },
    {
      holds: statementAboveImportSentences(setup).length === 0,
      missing: 'Setup suggests writing the order statement or the layers entry above an @import',
    },
    {
      holds: broken.length === 0,
      missing: `in-page links that resolve to no heading: ${broken.join(', ')}`,
    },
  ]
}

/**
 * What prune's README must say: the rule in a sentence with the link, and no second copy.
 */
function pruneReadmeFacts(readme: string): Fact[] {
  const section = sectionOrEmpty('### Layer order', readme)
  const linking = section.split('\n\n').find((paragraph) => paragraph.includes(RECIPE_URL)) ?? ''
  const fences = fencesIn(readme)
  const broken = brokenAnchors(readme)
  return [
    { holds: section !== '', missing: 'no "### Layer order" section' },
    { holds: linking !== '', missing: `does not link the recipe at ${RECIPE_URL}` },
    {
      holds: hasSentenceInOrder(linking, '`<link>`', 'root layout', 'never', '`@import`'),
      missing: 'does not state the <link> rule in the paragraph that links the recipe',
    },
    {
      holds: fences.every((fence) => !fence.body.includes('_document')),
      missing: 'holds a second copy of the recipe: a _document fence',
    },
    {
      holds: fences.every((fence) => !isRestateFence(fence)),
      missing: 'holds a second copy of the recipe: a restating @import fence',
    },
    {
      holds: fences.every((fence) => !/<link\s/.test(fence.body)),
      missing: 'holds a second copy of the recipe: a <link> fence',
    },
    {
      holds: inlineOnAppRouterSentences(section).length === 0,
      missing: 'recommends an inline or precedence <style> on the App Router',
    },
    {
      holds: broken.length === 0,
      missing: `in-page links that resolve to no heading: ${broken.join(', ')}`,
    },
  ]
}

/**
 * Whether `text` names the root layout on Next.js or links the recipe.
 */
const isPointingAtRecipe = (text: string): boolean =>
  hasSentence(text, 'next.js', 'root layout') || text.includes(RECIPE_URL)

/**
 * Everything wrong with what the four documents say about the layer order on Next.js, each problem
 * opening with the path of the document it is in. Empty when nothing is.
 */
export function recipeProblems(docs: RecipeDocs): string[] {
  const section = sectionOrEmpty(RECIPE_HEADING, docs.coreReadme)
  const guideLayers = sectionOrEmpty('## Layers', docs.agentGuide)
  return [
    ...missingOf(DOC_PATHS.coreReadme, coreReadmeFacts(docs.coreReadme)),
    ...(section === ''
      ? []
      : missingOf(DOC_PATHS.coreReadme, [
          ...placementFacts(section),
          ...externalImportFacts(section),
        ])),
    ...missingOf(DOC_PATHS.pruneReadme, pruneReadmeFacts(docs.pruneReadme)),
    ...missingOf(DOC_PATHS.baseUiReadme, [
      {
        holds: isPointingAtRecipe(sectionOrEmpty('## The stylesheet', docs.baseUiReadme)),
        missing: '"The stylesheet" neither names the root layout on Next.js nor links the recipe',
      },
    ]),
    ...missingOf(DOC_PATHS.agentGuide, [
      {
        holds: isPointingAtRecipe(guideLayers),
        missing: 'Layers neither names the root layout on Next.js nor links the recipe',
      },
      {
        holds: !/inverts\s+with\s+no\s+error/.test(guideLayers),
        missing: 'Layers still says the order inverts with no error',
      },
    ]),
  ]
}

/**
 * The fenced blocks and inline `<style>` elements of the docs that carry Nave's order statement,
 * read for the tests that pin the Next.js recipe: what kind of fence each is, whether it parses,
 * and where the tracked Markdown files hold an inline order statement. Node only. Not a test file
 * and registers no tests.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import postcss from 'postcss'
import { JsxEmit, transpileModule } from 'typescript'

import { extractFences, type Fence } from '../doc-fences.ts'
import { headingsWithOffsets, sectionOrEmpty } from './layer-order-markdown.ts'
import { closedStylesIn, selfClosingStylesIn } from './layer-order-styles.ts'

const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const REPO_ROOT = path.resolve(CORE_ROOT, '../..')

export const RECIPE_HEADING = '### Layer order on Next.js'

/**
 * A tracked file's text, by its path from the repository root.
 */
export const readTracked = (file: string): string =>
  readFileSync(path.join(REPO_ROOT, file), 'utf8')

export const fencesIn = (text: string): Fence[] => extractFences('README.md', text)

const isCss = (fence: Fence): boolean => fence.lang === 'css'
const isTsx = (fence: Fence): boolean => fence.lang === 'tsx'

/**
 * The module specifiers a fence imports, in the order it imports them.
 */
function importsOf(fence: Fence): string[] {
  return fence.body
    .matchAll(/^import\s+(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)
    .map((match) => match[1]!)
    .toArray()
}

const isStylesheet = (specifier: string): boolean =>
  specifier.endsWith('.css') || specifier === '@navecss/core/layers'

/**
 * What the recipe names as the root layout's first import: the stylesheet Setup has the reader
 * write, under either of its two names, or the layers entry itself.
 */
const ORDER_IMPORTS = new Set(['./app.css', './globals.css', '@navecss/core/layers'])

/**
 * Whether a fence is the root layout importing Nave's order first and a component after it.
 */
export function isImportFirstFence(fence: Fence): boolean {
  const imports = importsOf(fence)
  return (
    isTsx(fence) &&
    fence.body.includes('app/layout.tsx') &&
    imports.length > 1 &&
    ORDER_IMPORTS.has(imports[0]!) &&
    imports.slice(1).some((specifier) => !isStylesheet(specifier))
  )
}

/**
 * Whether a fence is the root layout linking another site's stylesheet inside its `<head>`.
 */
export function isLinkInHeadFence(fence: Fence): boolean {
  const head = /<head>([\s\S]*?)<\/head>/.exec(fence.body)?.[1] ?? ''
  return (
    isTsx(fence) &&
    fence.body.includes('app/layout.tsx') &&
    /<link\s[^>]*rel="stylesheet"[^>]*href="https:\/\//.test(head)
  )
}

export const LAYERS_IMPORT = "@import url('@navecss/core/layers');"

/**
 * A stylesheet's text with its comments removed and surrounding whitespace trimmed.
 */
const withoutCssComments = (css: string): string => css.replaceAll(/\/\*[\s\S]*?\*\//g, '').trim()

/**
 * Whether a fence is a stylesheet of the reader's own that opens with the layers import and then
 * declares a layer.
 */
export function isRestateFence(fence: Fence): boolean {
  const css = withoutCssComments(fence.body)
  return isCss(fence) && css.startsWith(LAYERS_IMPORT) && /@layer\s+[\w.-]+\s*\{/.test(css)
}

/**
 * Whether a fence is the Pages Router's `_document` with the order statement in an inline `<style>`.
 */
export function isDocumentFence(fence: Fence): boolean {
  return (
    isTsx(fence) &&
    fence.body.includes('pages/_document') &&
    /<Head>[\s\S]*<style>[\s\S]*@layer[\s\S]*<\/style>[\s\S]*<\/Head>/.test(fence.body)
  )
}

/**
 * The `_document` fence of the recipe. Throws when the recipe has none.
 */
export function documentFence(coreReadme: string): Fence {
  const found = fencesIn(sectionOrEmpty(RECIPE_HEADING, coreReadme)).find((fence) =>
    isDocumentFence(fence),
  )
  if (found === undefined) throw new Error(`"${RECIPE_HEADING}" holds no pages/_document fence`)
  return found
}

/**
 * Why a fence does not parse, or `undefined` when it does. A `css` fence is read by PostCSS and a
 * `tsx` fence by TypeScript, for syntax only.
 */
export function fenceSyntaxError(fence: Fence): string | undefined {
  if (isCss(fence)) {
    try {
      postcss.parse(fence.body)
      return undefined
    } catch (error) {
      return String(error)
    }
  }
  if (!isTsx(fence)) return undefined
  const { diagnostics = [] } = transpileModule(fence.body, {
    compilerOptions: { jsx: JsxEmit.Preserve },
    fileName: 'fence.tsx',
    reportDiagnostics: true,
  })
  const first = diagnostics[0]
  if (first === undefined) return undefined
  return typeof first.messageText === 'string' ? first.messageText : first.messageText.messageText
}

export interface InlineStatement {
  readonly file: string
  /**
   * The nearest heading line above the `<style>` element.
   */
  readonly heading: string
  /**
   * Whether the element sits on the App Router: in a fence that names a file under `app/`, or as
   * a `<style>` with `precedence`.
   */
  readonly isAppRouter: boolean
}

const ORDER_STATEMENT = /@layer\s+[\w.-]+\s*,/

/**
 * Every `<style>` element of `markdown` that carries an `@layer` order statement, in a fence or
 * inline, with the heading it sits under: one with a closing tag, and a self-closing one whose
 * attributes hold the statement (`dangerouslySetInnerHTML`). A `#` line inside a fenced block is
 * not a heading.
 */
export function inlineStatementsIn(file: string, markdown: string): InlineStatement[] {
  const headings = headingsWithOffsets(markdown)
  const fences = fencesIn(markdown)
  const elements = [...closedStylesIn(markdown), ...selfClosingStylesIn(markdown)]
  return elements
    .filter((match) => ORDER_STATEMENT.test(match.body ?? match.attributes))
    .toSorted((first, second) => first.index - second.index)
    .map((match) => {
      const fence = fences.find((candidate) => candidate.body.includes(match.text))
      return {
        file,
        heading: headings.findLast((heading) => heading.at < match.index)?.line ?? '',
        isAppRouter:
          match.attributes.includes('precedence') || /^\/\/ app\//m.test(fence?.body ?? ''),
      }
    })
}

/**
 * The Markdown files git tracks, from the repository root.
 */
export function trackedMarkdownFiles(): string[] {
  return execFileSync('git', ['ls-files', '-z', '--', '*.md'], { cwd: REPO_ROOT, encoding: 'utf8' })
    .split('\0')
    .filter((file) => file !== '')
}

/**
 * Every inline order statement in the Markdown files git tracks.
 */
export function trackedInlineStatements(): InlineStatement[] {
  return trackedMarkdownFiles().flatMap((file) => inlineStatementsIn(file, readTracked(file)))
}

/**
 * The text of the `<style>` in the `_document` fence: the string literal it renders.
 */
export function documentStatement(coreReadme: string): string {
  const literal = /<style>\s*\{\s*'([^']*)'\s*\}\s*<\/style>/.exec(documentFence(coreReadme).body)
  if (literal === null) throw new Error('the _document fence’s <style> holds no string literal')
  return literal[1]!
}

/**
 * Whether the text of `<Head>` in a `_document` fence opens with a `<style>` holding `statement`:
 * nothing, not even a `<meta>`, comes before it.
 */
export function isStyleFirstInHead(fenceBody: string, statement: string): boolean {
  const afterHead = fenceBody.slice(fenceBody.indexOf('<Head>') + '<Head>'.length).trimStart()
  return afterHead.startsWith('<style>') && afterHead.split('</style>', 1)[0]!.includes(statement)
}

/**
 * The texts among `texts`, by name, that say the order inverts "with no error", with how many
 * times each. A line break and the comment or quote marks that wrap a line count as one space.
 */
export function noErrorSentencesIn(
  texts: Readonly<Record<string, string>>,
): Record<string, number> {
  const found: Record<string, number> = {}
  for (const [name, text] of Object.entries(texts)) {
    const count = text
      .replaceAll(/\s*\n[ \t]*(\*|\/\/|>)?[ \t]*/g, ' ')
      .match(/inverts with no error/g)?.length
    if (count !== undefined) found[name] = count
  }
  return found
}

/**
 * Where the tracked Markdown files, the guide's generator and `layers.css` say the order inverts
 * "with no error". No tracked `CHANGELOG.md` holds the phrase, so none is left out.
 */
export function trackedNoErrorSentences(): Record<string, number> {
  const files = [
    ...trackedMarkdownFiles(),
    'packages/core/scripts/generate-skill.ts',
    'packages/core/src/layers.css',
  ]
  return noErrorSentencesIn(Object.fromEntries(files.map((file) => [file, readTracked(file)])))
}

export const VITE_HEADING = '#### Layer order'

/**
 * Whether a fence is the Vite page's `<head>` with the order statement in a `<style>`.
 */
const isViteFence = (fence: Fence): boolean =>
  fence.lang === 'html' &&
  /<head>[\s\S]*<style>[\s\S]*@layer[\s\S]*<\/style>[\s\S]*<\/head>/.test(fence.body)

/**
 * The `<head>` fence of the Vite plugin's "Layer order" section. Throws when it has none.
 */
export function viteFence(coreReadme: string): Fence {
  const found = fencesIn(sectionOrEmpty(VITE_HEADING, coreReadme)).find((fence) =>
    isViteFence(fence),
  )
  if (found === undefined) throw new Error(`"${VITE_HEADING}" holds no <head> fence`)
  return found
}

/**
 * The text of the `<style>` in the Vite fence, its line breaks and indentation folded to single
 * spaces.
 */
export function viteStatement(coreReadme: string): string {
  const style = closedStylesIn(viteFence(coreReadme).body)[0]
  if (style?.body === undefined) throw new Error('the Vite fence holds no <style>')
  return style.body.replaceAll(/\s+/g, ' ').trim()
}

/**
 * Whether the text of `<head>` in a fence opens with a `<style>`: nothing comes before it.
 */
export function isStyleFirstInViteHead(fenceBody: string): boolean {
  const afterHead = fenceBody.slice(fenceBody.indexOf('<head>') + '<head>'.length).trimStart()
  return afterHead.startsWith('<style>')
}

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
import { sectionOrEmpty } from './layer-order-markdown.ts'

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
 * inline, with the heading it sits under.
 */
export function inlineStatementsIn(file: string, markdown: string): InlineStatement[] {
  const headings = markdown
    .matchAll(/^#{1,6} .*$/gm)
    .map((match) => ({ at: match.index, line: match[0] }))
    .toArray()
  const fences = fencesIn(markdown)
  return (
    markdown
      // A `<style>` named in prose never closes: the body may not run past another `<style`.
      .matchAll(/<style\b([^>]*)>((?:(?!<style\b)[\s\S])*?)<\/style>/g)
      .filter((match) => ORDER_STATEMENT.test(match[2]!))
      .map((match) => {
        const fence = fences.find((candidate) => candidate.body.includes(match[0]))
        return {
          file,
          heading: headings.findLast((heading) => heading.at < match.index)?.line ?? '',
          isAppRouter: match[1]!.includes('precedence') || /^\/\/ app\//m.test(fence?.body ?? ''),
        }
      })
      .toArray()
  )
}

/**
 * The Markdown files git tracks, from the repository root.
 */
function trackedMarkdownFiles(): string[] {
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
 * The files among `files` that say the order inverts "with no error", with how many times each.
 */
export function noErrorSentences(files: readonly string[]): Record<string, number> {
  const found: Record<string, number> = {}
  for (const file of files) {
    const count = readTracked(file)
      .replaceAll(/\s*\n[ \t]*(\*|\/\/)?[ \t]*/g, ' ')
      .match(/inverts with no error/g)?.length
    if (count !== undefined) found[file] = count
  }
  return found
}

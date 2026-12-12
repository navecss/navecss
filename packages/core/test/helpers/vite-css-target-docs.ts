/**
 * Readers for the Vite CSS-target documentation tests: a file of the repository, a Markdown
 * section, whitespace flattening, the fences that run `navePlugin()` from `@navecss/core/vite`, the
 * paragraph that opens core's Lightning CSS part, and the shipped Markdown set. Not a test file.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import { extractFences, type Fence } from '../doc-fences.ts'
import { REPO_ROOT } from './floor-spellings.ts'

export const read = (relative: string): string =>
  readFileSync(path.join(REPO_ROOT, relative), 'utf8')

export const flat = (text: string): string => text.replaceAll(/\s+/g, ' ').trim()

/**
 * The text of a section: from its heading line to the next heading of the same or a shallower level.
 */
export function sectionOf(markdown: string, heading: string): string {
  const level = /^#+/.exec(heading)![0].length
  const start = markdown.indexOf(`\n${heading}\n`)
  if (start === -1) throw new Error(`no "${heading}" heading`)
  const rest = markdown.slice(start + heading.length + 2)
  const next = new RegExp(String.raw`\n#{1,${level}} `).exec(rest)
  return next ? rest.slice(0, next.index) : rest
}

const NAVE_PLUGIN_FROM_VITE =
  /import\s*\{[^}]*\bnavePlugin\b[^}]*\}\s*from\s*['"]@navecss\/core\/vite['"]/

/**
 * The fences of `markdown` whose body imports `navePlugin` from `@navecss/core/vite`.
 */
export function navePluginFences(file: string, markdown: string): Fence[] {
  return extractFences(file, markdown).filter((fence) => NAVE_PLUGIN_FROM_VITE.test(fence.body))
}

/**
 * The fences among `fences` that state a floor key.
 */
export function fencesStatingFloorKeys(fences: readonly Fence[]): Fence[] {
  return fences.filter((fence) => /cssTarget|targets/.test(fence.body))
}

/**
 * The paragraph and fences that open core's Lightning CSS part of `### Vite plugin setup`: from
 * the bold `css.transformer: 'lightningcss'` opening to the bold paragraph that follows it.
 */
export function lightningcssPart(coreReadme: string): string {
  const setup = sectionOf(coreReadme, '### Vite plugin setup')
  const start = setup.indexOf("**Under `css.transformer: 'lightningcss'`**")
  const end = setup.indexOf('**The end of every build is checked.**')
  if (start === -1 || end === -1) throw new Error('core README: no Lightning CSS part')
  return setup.slice(start, end)
}

/**
 * The Markdown a consumer is shipped: every package's README, every `*.md` its `package.json`
 * `files` lists (a directory is walked), core's agent skill, the root README, and every pending
 * changeset, which a release turns into changelog text. Repository-relative paths.
 */
export function shippedMarkdown(): string[] {
  const found = new Set<string>(['README.md'])
  const packageNames = readdirSync(path.join(REPO_ROOT, 'packages'))
  for (const name of packageNames) {
    const directory = `packages/${name}`
    if (!existsSync(path.join(REPO_ROOT, directory, 'package.json'))) continue
    found.add(`${directory}/README.md`)
    const manifest = JSON.parse(read(`${directory}/package.json`)) as { files?: string[] }
    const listed = (manifest.files ?? []).flatMap((entry) => markdownUnder(`${directory}/${entry}`))
    for (const file of listed) found.add(file)
  }
  const skills = markdownUnder('packages/core/skills')
  for (const file of skills) found.add(file)
  const pending = readdirSync(path.join(REPO_ROOT, '.changeset')).filter(
    (name) => name.endsWith('.md') && name !== 'README.md',
  )
  for (const name of pending) found.add(`.changeset/${name}`)
  return [...found]
    .filter((file) => existsSync(path.join(REPO_ROOT, file)))
    .toSorted((a, b) => a.localeCompare(b))
}

/**
 * The `.md` files at `relative` (a file) or under it (a directory), repository-relative.
 */
function markdownUnder(relative: string): string[] {
  const absolute = path.join(REPO_ROOT, relative)
  if (!existsSync(absolute)) return []
  if (!statSync(absolute).isDirectory()) return relative.endsWith('.md') ? [relative] : []
  return readdirSync(absolute, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => path.relative(REPO_ROOT, path.join(entry.parentPath, entry.name)))
}

/**
 * Occurrences of `baseline-widely-available` offered as a CSS target: any not written as the
 * value of `target:` (`build: { target: 'baseline-widely-available' }`) whose paragraph names
 * `cssTarget`. Returns the offending paragraphs.
 */
export function baselineOfferedAsCssTarget(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => flat(paragraph))
    .filter(
      (paragraph) =>
        /baseline-widely-available/i.test(paragraph) && paragraph.includes('cssTarget'),
    )
    .filter((sentence) => {
      const withoutBuildTarget = sentence.replaceAll(
        /(?<![A-Za-z])target:\s*['"]baseline-widely-available['"]/gi,
        '',
      )
      return /baseline-widely-available/i.test(withoutBuildTarget)
    })
}

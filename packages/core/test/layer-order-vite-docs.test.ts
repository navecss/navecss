/**
 * What core's README and its changeset say of the Vite check: the inline statement it prints, what
 * the check counts and the limit that follows, what it does not check and why, and the release
 * notice. Read at test time, by subject, never by sentence bytes.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import * as collect from '../src/collect.ts'
import { layersStatement, layersStatementOf, orderStatementLine } from './helpers/astro-readme.ts'
import { scanForBrainReferences } from './helpers/brain-reference-scan.ts'
import {
  isStyleFirstInViteHead,
  readTracked,
  REPO_ROOT,
  VITE_HEADING,
  viteFence,
  viteStatement,
} from './helpers/layer-order-fences.ts'
import { hasSentence, sectionOrEmpty } from './helpers/layer-order-markdown.ts'
import { changelogEntries, shippedChangesetProse } from './helpers/released-changeset.ts'

const CORE_README = 'packages/core/README.md'
const CHANGESET = '.changeset/layer-order-guard-core.md'
const CHANGELOG = 'packages/core/CHANGELOG.md'

const viteSection = (readme = readTracked(CORE_README)): string =>
  sectionOrEmpty(VITE_HEADING, readme)

/**
 * The sentences of `text`, whitespace folded, lower case, split where a sentence ends.
 */
const sentencesOf = (text: string): string[] =>
  text
    .replaceAll(/\s+/g, ' ')
    .toLowerCase()
    .split(/(?<=[.!?])\s+(?=[`a-z<[])/)
    .map((sentence) => sentence.trim())

describe('AC-layer-order-guard-31 (Vite fence): the inline statement the Vite section prints is the one @navecss/core/layers ships', () => {
  it('equals layers.css with its comments removed, the fence’s wrapping folded', () => {
    expect(viteStatement(readTracked(CORE_README))).toBe(layersStatement())
  })

  it('is the first element of <head> in the fence', () => {
    const { body } = viteFence(readTracked(CORE_README))

    expect(isStyleFirstInViteHead(body)).toBe(true)
  })

  it('control: a fence with another element ahead of the <style> is reported', () => {
    const body = viteFence(readTracked(CORE_README)).body.replace(
      '<head>',
      '<head>\n  <meta charset="utf-8" />',
    )

    expect(isStyleFirstInViteHead(body)).toBe(false)
  })

  it('control: a copy of layers.css with two layer names swapped reports a difference', () => {
    const css = readFileSync(path.join(REPO_ROOT, 'packages/core/src/layers.css'), 'utf8')
    const swapped = css.replace(
      'tokens.defaults, tokens.presets',
      'tokens.presets, tokens.defaults',
    )

    expect(viteStatement(readTracked(CORE_README))).not.toBe(layersStatementOf(swapped))
  })

  it('control: the Astro fence still equals it, so the three copies agree', () => {
    const astro = orderStatementLine()
      .replace(/^<style is:inline>/, '')
      .replace(/<\/style>$/, '')

    expect(astro).toBe(viteStatement(readTracked(CORE_README)))
  })
})

/**
 * What the Vite section is missing of the exclusions and the residual, by name.
 */
function viteSectionProblems(section: string): string[] {
  const sentences = sentencesOf(section)
  const counts = sentences.findIndex(
    (sentence) =>
      sentence.includes('inside `@media`') &&
      sentence.includes('`media` attribute') &&
      sentence.includes('counts'),
  )
  const residual = counts === -1 ? '' : (sentences[counts + 1] ?? '')
  const checks: Readonly<Record<string, boolean>> = {
    'the conditional @layer that counts': counts !== -1,
    'the residual, right after it': [
      'cannot know which conditions hold where the page is viewed',
      'condition is false',
      'order holds in the browser',
    ].every((fact) => residual.includes(fact)),
    'the fix clears the residual too': (sentences[counts + 2] ?? '').includes(
      'clears that failure too',
    ),
    'builds whose HTML pages Vite does not write, with Astro and the reason': hasSentence(
      section,
      'html pages vite does not write',
      'the framework writes them',
      'astro',
    ),
    'CSS a page’s scripts add after it loads': hasSentence(
      section,
      "page's scripts add after it loads",
    ),
    'the dev server, with the reason': hasSentence(section, 'the dev server', 'writes no bundle'),
  }
  return Object.entries(checks)
    .filter(([, isPresent]) => !isPresent)
    .map(([name]) => name)
}

describe('AC-layer-order-guard-23 (Vite set): the Vite section states each exclusion and the residual, with their reasons', () => {
  it('nothing is missing', () => {
    expect(viteSectionProblems(viteSection())).toEqual([])
  })

  it.each([
    [
      'builds whose HTML pages Vite does not write, with Astro and the reason',
      /a build whose HTML pages Vite does not write[^;]*; /,
    ],
    [
      'CSS a page’s scripts add after it loads',
      /CSS that a page's scripts add after it loads[^;]*; /,
    ],
    ['the dev server, with the reason', /and the dev server, which writes no bundle/],
  ])('control: a copy without %s reds the row', (name, pattern) => {
    const folded = viteSection().replaceAll(/\s+/g, ' ')
    const removed = folded.replace(pattern, '')

    expect(removed).not.toBe(folded)
    expect(viteSectionProblems(removed)).toContain(name)
  })

  it('control: a copy without the residual sentence reds the row', () => {
    const folded = viteSection().replaceAll(/\s+/g, ' ')
    const removed = folded.replace(/The build cannot know[^.]*\./, '')

    expect(removed).not.toBe(folded)
    expect(viteSectionProblems(removed)).toContain('the residual, right after it')
  })
})

/**
 * The items of the Vite section's "not checked" sentence.
 */
function notChecked(section: string): string[] {
  const sentence = sentencesOf(section).find((text) => text.includes('are not checked:'))
  if (sentence === undefined) return []
  return sentence
    .slice(sentence.indexOf(':') + 1)
    .split(/;\s*(?:and\s+)?/)
    .map((item) => item.replace(/\.$/, '').trim())
    .filter((item) => item !== '')
}

/**
 * Each exclusion's behaviour row, or `docs only`.
 */
const SUBJECTS: readonly (readonly [RegExp, string])[] = [
  [/html pages vite does not write/, 'AC-layer-order-guard-11'],
  [/the dev server/, 'AC-layer-order-guard-39'],
  [/scripts add after it loads/, 'docs only'],
]

/**
 * The titles of this package's `describe` blocks, across its test files.
 */
function testTitles(): string[] {
  const root = path.join(REPO_ROOT, 'packages/core/test')
  return readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.test.ts'))
    .flatMap((file) => {
      const text = readFileSync(path.join(root, file), 'utf8')
      return text
        .matchAll(/^describe\('([^']+)'/gm)
        .map((match) => match[1]!)
        .toArray()
    })
}

const subjectOf = (item: string): string | undefined =>
  SUBJECTS.find(([pattern]) => pattern.test(item))?.[1]

describe('AC-layer-order-guard-24 (Vite rows): each exclusion is shown as behaviour or listed as docs only', () => {
  it('the section lists three, and each has a row or is docs only', () => {
    expect(notChecked(viteSection()).map((item) => subjectOf(item))).toEqual([
      'AC-layer-order-guard-11',
      'docs only',
      'AC-layer-order-guard-39',
    ])
  })

  it('each row it cites is a test of this package, by its title', () => {
    const titles = testTitles()
    const cited = SUBJECTS.map(([, row]) => row).filter((row) => row !== 'docs only')

    const isTitled = (row: string): boolean =>
      titles.some((title) => title.startsWith(row) && !/\d/.test(title[row.length] ?? ''))

    expect(cited.filter((row) => !isTitled(row))).toEqual([])
  })

  it('the pages that pass silently are behaviour rows too: none (AC-37) and only the token layers (AC-46)', () => {
    expect(
      hasSentence(
        viteSection(),
        "registers none of nave's layers passes",
        'only the two token layers',
      ),
    ).toBe(true)
  })

  it('control: an exclusion with no row and not listed reds the row', () => {
    const section = viteSection().replace(
      'and the dev server, which',
      'the preview server, which serves it; and the dev server, which',
    )

    expect(notChecked(section).map((item) => subjectOf(item))).toContain(undefined)
  })
})

/**
 * The core changeset's text and the bump it ships: from its front matter while it is pending, from
 * the CHANGELOG heading its entry sits under once the release has consumed it.
 */
function shippedChangeset(): { readonly bump: string; readonly text: string } {
  const text = shippedChangesetProse(
    path.join(REPO_ROOT, CHANGESET),
    path.join(REPO_ROOT, CHANGELOG),
    '`vite build` now fails on a page',
  )
  const pending = /^---\n'@navecss\/core': (\w+)\n---/.exec(text)
  if (pending) return { bump: pending[1]!, text }
  const entry = changelogEntries(readTracked(CHANGELOG)).find((item) => item.text === text)
  return { bump: entry?.kind.replace(/ Changes$/, '').toLowerCase() ?? '', text }
}

/**
 * What the core changeset is missing, by name, for its text and the bump it ships.
 */
function changesetProblems(text: string, bump: string): string[] {
  const body = text.replaceAll(/\s+/g, ' ')
  const named = Object.keys(collect).filter((name) => body.includes(`\`${name}()\``))
  const checks: Readonly<Record<string, boolean>> = {
    'a @navecss/core minor': bump === 'minor',
    'the failure notice, naming the build':
      body.includes('`vite build` now fails') && body.includes('where it passed before'),
    'the exported reader, by its real name':
      named.includes('replayLayerOrder') && !/`<[^>]+>\(\)`/.test(body),
    'the residual':
      body.includes('counts even where its condition is false') &&
      body.includes('the same fix clears it'),
    'another site’s stylesheet warns, and the <style> fixes it':
      body.includes("another site's URL") &&
      body.includes('it warns') &&
      body.includes("`<style>` first in the page's `<head>`"),
    'the "some" warning': body.includes("some of Nave's seven layers and not all gets a warning"),
    'no public file called unreadable': !/public[^.]*unreadable|unreadable[^.]*public/i.test(body),
  }
  return Object.entries(checks)
    .filter(([, isPresent]) => !isPresent)
    .map(([name]) => name)
}

describe('AC-layer-order-guard-27 (core): the core changeset', () => {
  const { bump, text } = shippedChangeset()

  it('is a @navecss/core minor that says everything the release owes', () => {
    expect(changesetProblems(text, bump)).toEqual([])
  })

  it('holds no private tracker reference, persona id or dated id', () => {
    expect(() => scanForBrainReferences(text, CHANGESET)).not.toThrow()
  })

  it('the group stays fixed: tokens, core and prune', () => {
    const config = JSON.parse(readTracked('.changeset/config.json')) as { fixed: string[][] }

    expect(config.fixed).toContainEqual(['@navecss/tokens', '@navecss/core', '@navecss/prune'])
  })

  it('the exclusions it lists are Vite’s: Astro’s pages and the dev server', () => {
    expect(hasSentence(text, 'html pages vite does not write', 'astro')).toBe(true)
    expect(hasSentence(text, 'the dev server')).toBe(true)
  })

  it('the exports table row for collect names the layer order, at the width of the row it replaced', () => {
    const row = readTracked(CORE_README)
      .split('\n')
      .find((line) => line.startsWith('| `@navecss/core/collect`'))

    expect(row).toContain('the layer order of a page')
    expect(row!.split('|', 3)[2]!.trim()).toHaveLength(113)
  })

  it('control: a patch bump reds the row', () => {
    expect(changesetProblems(text, 'patch')).toContain('a @navecss/core minor')
  })

  it.each([
    [
      'the failure notice, naming the build',
      (copy: string) => copy.replace(/where it\s+passed before/, 'as before'),
    ],
    [
      'the exported reader, by its real name',
      (copy: string) => copy.replace('`replayLayerOrder()`', '`<reader>()`'),
    ],
    [
      'no public file called unreadable',
      (copy: string) => `${copy}\nA file in \`public/\` is unreadable too.\n`,
    ],
  ])('control: a copy without %s reds the row', (name, change) => {
    const copy = change(text)

    expect(copy).not.toBe(text)
    expect(changesetProblems(copy, bump)).toContain(name)
  })
})

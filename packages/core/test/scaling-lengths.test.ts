/**
 * Core's own lengths follow the page's root font size: the focus ring's offset and the fallback of
 * its width are one expression, and no other px length is left in an atom or in the reset, but for
 * the 1px box of the visually hidden atoms.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'
import { describe, expect, it } from 'vitest'

import { atoms } from '../src/atoms.ts'
import { RING_LENGTH, RING_WIDTH } from './helpers/ring-length.ts'

const PACKAGES = path.resolve(import.meta.dirname, '../..')
const CORE = path.join(PACKAGES, 'core')
const atomicCss = readFileSync(path.join(CORE, 'dist/atomic.css'), 'utf8')
const resetCss = readFileSync(path.join(CORE, 'src/reset.css'), 'utf8')

interface Found {
  readonly at: string
  readonly property: string
  readonly value: string
}

/**
 * Every declaration of a stylesheet with the selectors around it, comments left out.
 */
const declarationsOf = (css: string): Found[] => {
  const found: Found[] = []
  postcss.parse(css).walkDecls((node) => {
    const selectors: string[] = []
    let parent: postcss.Container | postcss.Document | undefined = node.parent
    while (parent !== undefined && parent.type !== 'root') {
      if (parent.type === 'rule') selectors.unshift((parent as postcss.Rule).selector)
      parent = parent.parent
    }
    found.push({
      at: selectors.join(' '),
      property: node.prop,
      value: node.value.replaceAll(/\s+/g, ' '),
    })
  })
  return found
}

/**
 * The ring lengths of a sheet that are not the one expression: every `outline-offset` and every
 * fallback of the ring's width.
 */
const ringProblems = (css: string): string[] =>
  declarationsOf(css)
    .filter(
      ({ property, value }) =>
        property === 'outline-offset' || value.includes('--nave-border-width-focus,'),
    )
    .filter(
      ({ property, value }) => value !== (property === 'outline-offset' ? RING_LENGTH : RING_WIDTH),
    )
    .map(({ at, property, value }) => `${at} ${property}: ${value}`)

describe("AC-scaling-lengths-03 covers: R3 (core's focus ring is one expression)", () => {
  it('gives the focusRing atom the expression as its offset and as the fallback of its width', () => {
    const ring = atoms.focusRing.pseudos[':focus-visible']

    expect(ring['outline-offset']).toBe(RING_LENGTH)
    expect(ring['outline-width']).toBe(RING_WIDTH)
  })

  it('builds no other ring offset or width fallback into the atomic stylesheet', () => {
    expect(declarationsOf(atomicCss).some(({ value }) => value === RING_LENGTH)).toBe(true)
    expect(ringProblems(atomicCss)).toEqual([])
  })

  it('names a ring one character away from the expression (control)', () => {
    const planted = `.x { outline-offset: 2px } .y { outline-width: var(--nave-border-width-focus, round(down, max(2px, 0.125rem), 2px)) }`

    expect(ringProblems(planted)).toEqual([
      '.x outline-offset: 2px',
      '.y outline-width: var(--nave-border-width-focus, round(down, max(2px, 0.125rem), 2px))',
    ])
  })
})

/**
 * The atoms whose box is 1px on purpose. A zero-size box is dropped from the accessibility tree by
 * some assistive technology, and the box must not grow with the text: it is there to be invisible.
 */
const HIDDEN_BOX = {
  owners: new Set(['.nave-sr-only', '.nave-sr-only-focusable']),
  values: { height: '1px', margin: '-1px', width: '1px' } as Readonly<Record<string, string>>,
}

const PX = /-?[\d.]+px\b/

/**
 * The px lengths of a sheet that are neither the hidden box's nor inside the ring's expression.
 */
const pxProblems = (css: string): string[] =>
  declarationsOf(css)
    .filter(({ value }) => PX.test(value.replaceAll(RING_LENGTH, () => ' ')))
    .filter(
      ({ at, property, value }) =>
        !(HIDDEN_BOX.owners.has(at) && HIDDEN_BOX.values[property] === value),
    )
    .map(({ at, property, value }) => `${at} ${property}: ${value}`)

describe('AC-scaling-lengths-07 covers: R6 (the hidden box does not scale)', () => {
  it.each(['srOnly', 'srOnlyFocusable'] as const)(
    'keeps the 1px box and its -1px margin on %s while it is hidden',
    (name) => {
      expect(atoms[name].declarations).toMatchObject(HIDDEN_BOX.values)
    },
  )
})

describe('AC-scaling-lengths-15 covers: R10 (a px length in an atom or in the reset fails)', () => {
  it('finds no px in the atoms but the hidden box and the ring', () => {
    expect(declarationsOf(atomicCss).length).toBeGreaterThan(80)
    expect(pxProblems(atomicCss)).toEqual([])
  })

  it('finds no px in the reset', () => {
    expect(declarationsOf(resetCss).length).toBeGreaterThan(40)
    expect(pxProblems(resetCss)).toEqual([])
  })

  it('names each px that comes back (control)', () => {
    const planted = [
      '.nave-gap { gap: 3px }',
      '.nave-border { border-width: 1px }',
      '.nave-sr-only { padding: 1px }',
      '.nave-x { inset: round(down, max(2px, 0.125rem), 2px) }',
    ].join('\n')

    expect(pxProblems(planted)).toEqual([
      '.nave-gap gap: 3px',
      '.nave-border border-width: 1px',
      '.nave-sr-only padding: 1px',
      '.nave-x inset: round(down, max(2px, 0.125rem), 2px)',
    ])
  })
})

/**
 * Text that was true while the ring's offset was a fixed 2px, every token was registered and the
 * component stylesheet declared no custom property.
 */
const REPLACED_TEXT = [
  'outline-offset: 2px',
  'var(--nave-border-width-focus, 2px)',
  'single 1px line',
  'registered exactly once',
  'declares no custom property',
]

const filesUnder = (at: string): string[] => {
  if (!existsSync(at)) return []
  if (!statSync(at).isDirectory()) return [at]
  return readdirSync(at)
    .filter((entry) => entry !== 'node_modules')
    .flatMap((entry) => filesUnder(path.join(at, entry)))
}

/**
 * The files a package publishes, its changelog left out. When its `dist` has not been built (a run
 * of this package's tests alone builds only what this package needs), the sources `dist` is built
 * from stand in for it, so the scan never passes by finding nothing.
 */
const shippedFiles = (name: string): string[] => {
  const directory = path.join(PACKAGES, name)
  const { files } = JSON.parse(readFileSync(path.join(directory, 'package.json'), 'utf8')) as {
    files: string[]
  }
  const entries = files.filter((entry) => !entry.startsWith('!'))
  const isBuilt = existsSync(path.join(directory, 'dist'))
  return ['README.md', 'package.json', ...entries, ...(isBuilt ? [] : ['src', 'styles'])]
    .flatMap((entry) => filesUnder(path.join(directory, entry)))
    .filter((file) => !file.endsWith('CHANGELOG.md'))
}

const flat = (text: string): string => text.replaceAll(/\s*\n[ \t]*(?:\*[ \t]?)?/g, ' ')

const replacedTextIn = (file: string, text: string): string[] =>
  REPLACED_TEXT.filter((old) => flat(text).includes(old)).map(
    (old) => `${path.relative(PACKAGES, file)}: ${old}`,
  )

describe('AC-scaling-lengths-19 covers: R12 (no published file says what is no longer true)', () => {
  it.each(['tokens', 'core', 'prune', 'base-ui'])('finds none of it in %s', (name) => {
    const files = shippedFiles(name)

    expect(files.length).toBeGreaterThan(3)
    expect(files.flatMap((file) => replacedTextIn(file, readFileSync(file, 'utf8')))).toEqual([])
  })

  it.each(REPLACED_TEXT)('names a file that says "%s" (control)', (old) => {
    const [file] = shippedFiles('core')
    const text = `${readFileSync(file!, 'utf8')}\n * and here ${old.replace(' ', '\n * ')}\n`

    expect(replacedTextIn(file!, text)).toContain(`core/README.md: ${old}`)
  })
})

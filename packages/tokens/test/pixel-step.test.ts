/**
 * `$extensions["dev.navecss.pixelStep"]`: a length whose size follows the page's root font size in
 * whole pixels and never goes below its size at a 16px root. The format's `dimension` holds one
 * number and one unit, so the step sits beside the value and the build writes the expression.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { build, validate } from '../src/facade.ts'
import { inWholePixels } from '../src/pixel-step.ts'
import { buildBudget } from './helpers/build-budget.ts'
import { rootDeclarations } from './helpers/built-css.ts'
import { registerScratchCleanup, scratchDir } from './helpers/scratch-dir.ts'
import { sourceTokens, type SourceTree } from './helpers/token-source.ts'

registerScratchCleanup()

const PACKAGE_ROOT = path.resolve(import.meta.dirname, '..')
const KEY = 'dev.navecss.pixelStep'
const SEED = '#0f766e'

const source = JSON.parse(
  readFileSync(path.join(PACKAGE_ROOT, 'tokens.json'), 'utf8'),
) as SourceTree

const rem = (value: number): unknown => ({ unit: 'rem', value })
const px = (value: number): unknown => ({ unit: 'px', value })

const stepped = ($value: unknown, step: unknown, $type = 'dimension'): SourceTree => ({
  $extensions: { [KEY]: step },
  $type,
  $value,
})

/**
 * Nave's own source with more tokens in a group of their own, away from `borderWidth`.
 */
const sourceWith = (gauge: SourceTree): SourceTree => ({ ...structuredClone(source), gauge })

const written = (tree: SourceTree): { file: string; outDir: string } => {
  const dir = scratchDir('navecss-pixel-step-')
  const file = path.join(dir, 'source.json')
  writeFileSync(file, JSON.stringify(tree))
  return { file, outDir: path.join(dir, 'out') }
}

const declaredFrom = async (tree: SourceTree): Promise<Map<string, string>> => {
  const { file, outDir } = written(tree)
  await build({ outDir, seed: SEED, source: file })
  return rootDeclarations(readFileSync(path.join(outDir, 'tokens.css'), 'utf8'))
}

const withoutExtensions = (node: unknown): unknown => {
  if (Array.isArray(node)) return node.map((item) => withoutExtensions(item))
  if (typeof node !== 'object' || node === null) return node
  return Object.fromEntries(
    Object.entries(node)
      .filter(([key]) => key !== '$extensions')
      .map(([key, value]) => [key, withoutExtensions(value)]),
  )
}

const ONE_STEP = stepped(rem(0.1875), 1)
const TWO_STEPS = stepped(rem(0.25), 2)

describe(
  'AC-scaling-lengths-12 covers: R9 (a pixel step beside a rem value builds the expression)',
  { timeout: buildBudget(1) },
  () => {
    it("builds the expression from Nave's own source, whatever the token's path", async () => {
      const source = sourceWith({ one: ONE_STEP, two: TWO_STEPS })
      const declared = await declaredFrom(source)

      expect(declared.get('--nave-gauge-one')).toBe('round(down, max(3px, 0.1875rem), 1px)')
      expect(declared.get('--nave-gauge-two')).toBe('round(down, max(4px, 0.25rem), 2px)')
      expect(declared.get('--nave-border-width-focus')).toBe('round(down, max(2px, 0.125rem), 1px)')
    })

    it('emits a token without the key as it is written, a px border width included', async () => {
      const tree = sourceWith({
        plain: { $type: 'dimension', $value: rem(0.125) },
        pixels: { $type: 'dimension', $value: px(3) },
      })
      const borderWidth = tree.borderWidth as SourceTree
      borderWidth.sm = { $type: 'dimension', $value: px(1) }
      const declared = await declaredFrom(tree)

      expect(declared.get('--nave-gauge-plain')).toBe('0.125rem')
      expect(declared.get('--nave-gauge-pixels')).toBe('3px')
      expect(declared.get('--nave-border-width-sm')).toBe('1px')
    })

    it('follows an alias to a value that has a step, and takes a step of its own on a plain one', async () => {
      const declared = await declaredFrom(
        sourceWith({
          base: { $type: 'dimension', $value: rem(0.25) },
          own: stepped('{gauge.base}', 2),
          same: { $type: 'dimension', $value: '{borderWidth.focus}' },
        }),
      )

      expect(declared.get('--nave-gauge-own')).toBe('round(down, max(4px, 0.25rem), 2px)')
      expect(declared.get('--nave-gauge-same')).toBe('round(down, max(2px, 0.125rem), 1px)')
    })

    it('leaves every token that carries the key a lawful dimension, with one vendor key', () => {
      const marked = sourceTokens(source).filter(([, token]) => token.$extensions !== undefined)

      expect(marked.map(([at]) => at)).toEqual([
        'borderWidth.sm',
        'borderWidth.focus',
        'borderWidth.mark',
        'borderWidth.lg',
      ])
      for (const [, token] of marked) {
        expect(token.$type).toBe('dimension')
        expect(token.$value).toEqual({ unit: 'rem', value: expect.any(Number) as number })
        expect(Object.keys(token.$extensions ?? {})).toEqual([KEY])
      }
    })

    it('builds the plain rem values from the same source with every $extensions removed', async () => {
      const source = sourceWith({ one: ONE_STEP })
      const declared = await declaredFrom(withoutExtensions(source) as SourceTree)

      expect(declared.get('--nave-gauge-one')).toBe('0.1875rem')
      expect(declared.get('--nave-border-width-focus')).toBe('0.125rem')
      expect(declared.get('--nave-border-width-lg')).toBe('0.25rem')
    })
  },
)

const VALUE_RULE = /needs a rem value above 0/
const STEP_RULE = /needs a pixel step that is a whole number above 0/
const MULTIPLE_RULE = /is not a multiple of its pixel step/

const REFUSED: readonly (readonly [string, SourceTree, RegExp])[] = [
  ['a px value', stepped(px(2), 1), VALUE_RULE],
  ['a zero', stepped(rem(0), 1), VALUE_RULE],
  ['a negative rem', stepped(rem(-0.125), 1), VALUE_RULE],
  ['a token that is not a dimension', stepped(2, 1, 'number'), VALUE_RULE],
  ['a step of 0', stepped(rem(0.125), 0), STEP_RULE],
  ['a step of -1', stepped(rem(0.125), -1), STEP_RULE],
  ['a step of 1.5', stepped(rem(0.125), 1.5), STEP_RULE],
  ['a step written as text', stepped(rem(0.125), '2'), STEP_RULE],
  ['a step of true', stepped(rem(0.125), true), STEP_RULE],
  ['a 3px size with a step of 2', stepped(rem(0.1875), 2), MULTIPLE_RULE],
]

const BIN = path.join(PACKAGE_ROOT, 'dist/lib/bin.js')

describe(
  'AC-scaling-lengths-13 covers: R9 (an unlawful pixel step stops the build)',
  { timeout: buildBudget(1) },
  () => {
    it.each(REFUSED)('refuses %s, naming the token and the rule', async (_case, token, rule) => {
      const { file, outDir } = written(sourceWith({ probe: token }))
      const refusal = build({ outDir, seed: SEED, source: file })

      await expect(refusal).rejects.toThrow(rule)
      await expect(refusal).rejects.toThrow(/"gauge\.probe"/)
      expect(existsSync(outDir)).toBe(false)
    })

    it.each(REFUSED)('stops the command on %s, with no file written', (_case, token, rule) => {
      const { file, outDir } = written(sourceWith({ probe: token }))
      const run = spawnSync(
        process.execPath,
        [BIN, 'build', `--seed=${SEED}`, `--source=${file}`, `--out=${outDir}`],
        {
          cwd: path.dirname(file),
          encoding: 'utf8',
          // Vitest cannot interrupt a synchronous child, so the child's own limit bounds a hang.
          // A killed child has no exit code, which the status check below reports.
          killSignal: 'SIGKILL',
          timeout: buildBudget(1),
        },
      )

      expect(run.status).toBe(1)
      expect(run.stderr).toMatch(rule)
      expect(run.stderr).toContain('"gauge.probe"')
      expect(existsSync(outDir)).toBe(false)
    })

    it('refuses a step of its own on an alias to a token that has one', async () => {
      const alias = stepped('{gauge.target}', 1)
      const { file, outDir } = written(sourceWith({ probe: alias, target: ONE_STEP }))
      const refusal = build({ outDir, seed: SEED, source: file })

      await expect(refusal).rejects.toThrow(VALUE_RULE)
      await expect(refusal).rejects.toThrow(/"gauge\.probe"/)
      expect(existsSync(outDir)).toBe(false)
    })

    it('builds the lawful neighbour of each (control)', async () => {
      const source = sourceWith({ even: TWO_STEPS, odd: ONE_STEP })
      const declared = await declaredFrom(source)

      expect(declared.get('--nave-gauge-even')).toBe('round(down, max(4px, 0.25rem), 2px)')
      expect(declared.get('--nave-gauge-odd')).toBe('round(down, max(3px, 0.1875rem), 1px)')
    })
  },
)

const VENDOR = { 'com.example.note': true }

/**
 * A source with `extensions` at one place: a group, the document root, or a token.
 */
const placed = (
  at: 'group' | 'root' | 'token',
  extensions: Record<string, unknown>,
): SourceTree => {
  const tree = sourceWith({ probe: { $type: 'dimension', $value: rem(0.25) } })
  const gauge = tree.gauge as SourceTree
  const nodes = { group: gauge, root: tree, token: gauge.probe as SourceTree }
  const target = nodes[at]
  target.$extensions = { ...(target.$extensions as object | undefined), ...extensions }
  return tree
}

const MISPLACED = [
  ['the key on a group', placed('group', { [KEY]: 1 }), '"gauge"'],
  ['the key on the document root', placed('root', { [KEY]: 1 }), 'the document root'],
  ['a misspelt key on a token', placed('token', { 'dev.navecss.pixelstep': 1 }), '"gauge.probe"'],
  ['an unknown key on a group', placed('group', { 'dev.navecss.other': 1 }), '"gauge"'],
] as const

describe(
  "AC-scaling-lengths-13 covers: R9 (a key of Nave's that would be ignored stops the build)",
  { timeout: buildBudget(1) },
  () => {
    it.each(MISPLACED)('refuses %s, naming the node', async (_case, tree, node) => {
      const { file, outDir } = written(tree)
      const refusal = build({ outDir, seed: SEED, source: file })

      await expect(refusal).rejects.toThrow(node)
      expect(existsSync(outDir)).toBe(false)
    })

    it.each(MISPLACED)('stops the command on %s, with no file written', (_case, tree, node) => {
      const { file, outDir } = written(tree)
      const run = spawnSync(
        process.execPath,
        [BIN, 'build', `--seed=${SEED}`, `--source=${file}`, `--out=${outDir}`],
        {
          cwd: path.dirname(file),
          encoding: 'utf8',
          killSignal: 'SIGKILL',
          timeout: buildBudget(1),
        },
      )

      expect(run.status).toBe(1)
      expect(run.stderr).toContain(node)
      expect(existsSync(outDir)).toBe(false)
    })

    it.each(MISPLACED)('fails validation on %s', async (_case, tree, node) => {
      const { file } = written(tree)

      await expect(validate({ source: file })).rejects.toThrow(node)
    })

    it("builds a source with Nave's two document keys on its root (control)", async () => {
      const tree = sourceWith({ probe: { $type: 'dimension', $value: rem(0.25) } })
      tree.$extensions = { 'dev.navecss.format': {}, 'dev.navecss.theming': {} }

      const declared = await declaredFrom(tree)

      expect(declared.get('--nave-gauge-probe')).toBe('0.25rem')
    })

    it("builds with another vendor's key on a token, a group and the root (control)", async () => {
      for (const at of ['token', 'group', 'root'] as const) {
        const declared = await declaredFrom(placed(at, VENDOR))

        expect(declared.get('--nave-gauge-probe')).toBe('0.25rem')
      }
    })
  },
)

describe('AC-scaling-lengths-13 covers: R9 (which rem spellings a pixel step reads)', () => {
  it.each(['1rem', '16rem', '0.25rem', '.5rem', '01.50rem'])('reads %s', (value) => {
    expect(inWholePixels('a', value, 1)).toContain(value)
  })

  it.each([
    'rem',
    '.rem',
    '1.rem',
    '1..5rem',
    '1.5.5rem',
    '-1rem',
    '1e-7rem',
    ' 1rem',
    '1rem ',
    '1px',
    '0rem',
    '0.0rem',
  ])('refuses %j', (value) => {
    expect(() => inWholePixels('a', value, 1)).toThrow(/needs a rem value above 0/)
  })
})

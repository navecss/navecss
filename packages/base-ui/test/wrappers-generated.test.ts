import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { generateWrappers } from '../scripts/generate-wrappers.ts'
import { readLaterTypes } from '../scripts/wrappers/floor.ts'
import { filesUnder, SRC_DIR } from './support/dist.ts'
import {
  FEEDBACK_PASS_THROUGHS,
  FEEDBACK_SUBPATHS,
  FEEDBACK_TABLE_P,
  FEEDBACK_TOP,
} from './support/feedback-subpaths.ts'
import { COMPLETION_SUBPATHS, SINGLE_COMPONENT, topName } from './support/subpaths.ts'
import { tableP } from './support/table-p.ts'

const byName = (a: string, b: string): number => a.localeCompare(b)

// The line that declares a part in its subpath's parts module. A component with no parts, such as
// `Menubar`, is declared under its own name.
const declaration = (generated: ReadonlyMap<string, string>, part: string): string => {
  const [top = '', name = top] = part.split('.', 2)
  const subpath = COMPLETION_SUBPATHS.find((candidate) => topName(candidate) === top) ?? ''
  const text = generated.get(`${subpath}/parts.generated.ts`) ?? ''
  const prefix = `export const ${SINGLE_COMPONENT.has(subpath) ? top : name}:`
  return text.split('\n').find((line) => line.startsWith(prefix)) ?? ''
}

// The line that declares a part of the seven in its subpath's parts module: `Toast.Root` is the
// `Root` of `toast/parts.generated.ts`, and `Separator`, a single component, is declared under its
// own name.
const declarationOfTheSeven = (generated: ReadonlyMap<string, string>, part: string): string => {
  const [top = '', name = top] = part.split('.', 2)
  const subpath = FEEDBACK_SUBPATHS.find((candidate) => FEEDBACK_TOP[candidate] === top) ?? ''
  const text = generated.get(`${subpath}/parts.generated.ts`) ?? ''
  return text.split('\n').find((line) => line.startsWith(`export const ${name}:`)) ?? ''
}

/**
 * The wrappers of `src/` are written by `scripts/generate-wrappers.ts` from the installed Base UI
 * and the roster, which throws when the roster names a part Base UI does not have. This is what
 * keeps a hand edit, a stale file and a Base UI that gained a part from going unnoticed. To
 * regenerate: `pnpm --filter @navecss/base-ui run generate`.
 */
describe('the generated wrapper modules', () => {
  const generated = generateWrappers()

  it('are the files on disk, and no others', () => {
    const onDisk = filesUnder(SRC_DIR, ['.ts']).filter((file) => file !== 'part.ts')
    expect(onDisk.toSorted(byName)).toEqual(generated.keys().toArray().toSorted(byName))
  })

  it('are the files on disk, byte for byte', () => {
    const stale = generated
      .entries()
      .filter(([file, text]) => readFileSync(path.join(SRC_DIR, file), 'utf8') !== text)
      .map(([file]) => file)
      .toArray()
    expect(stale).toEqual([])
  })

  it('list the subpaths in the same order under any locale', () => {
    // Czech sorts "ch" as a letter after "h", so `checkbox` moves unless the order is by code unit.
    const print = `
      const { generateWrappers } = await import('./scripts/generate-wrappers.ts')
      const { locale } = new Intl.Collator().resolvedOptions()
      process.stdout.write(JSON.stringify({ locale, index: generateWrappers().get('index.ts') }))
    `
    const run = spawnSync(process.execPath, ['--input-type=module', '-e', print], {
      cwd: path.dirname(SRC_DIR),
      encoding: 'utf8',
      env: { ...process.env, LC_ALL: 'cs_CZ.UTF-8' },
    })
    expect(run.status, run.stderr).toBe(0)
    const { index, locale } = JSON.parse(run.stdout) as { index: string; locale: string }
    expect(locale, 'LC_ALL took effect in the spawned process').toMatch(/^cs/)
    expect(index).toBe(readFileSync(path.join(SRC_DIR, 'index.ts'), 'utf8'))
  })

  it('refuses a subpath newer than the floor once the current Base UI is a later minor than the one it came in', () => {
    expect(() => readLaterTypes({ 'password-field': '1.10.0' }, '1.11.0')).toThrow(
      'password-field came in Base UI 1.10.0 and the current one is 1.11.0',
    )
    expect(
      readLaterTypes({ 'password-field': '1.10.0' }, '1.10.1').map(({ subpath }) => subpath),
    ).toEqual(['password-field'])
  })

  it('has an index module and a parts module for each of the six', () => {
    const files = COMPLETION_SUBPATHS.flatMap((subpath) => [
      `${subpath}/index.ts`,
      `${subpath}/parts.generated.ts`,
    ])
    expect(files.filter((file) => !generated.has(file))).toEqual([])
  })

  it('keeps a part empty by default only where ADR 0010 names it', () => {
    const empty = generated
      .entries()
      .flatMap(([file, text]) =>
        text
          .matchAll(/^export const (\w+):.*\bwrapEmptyPart\(/gm)
          .map((match) => `${file.split('/', 1)[0] ?? ''}/${match[1] ?? ''}`),
      )
      .toArray()

    expect(empty.toSorted(byName)).toEqual([
      'autocomplete/Clear',
      'autocomplete/Icon',
      'combobox/Clear',
      'combobox/Icon',
      'combobox/ItemIndicator',
      'listbox/ItemIndicator',
      'navigation-menu/Icon',
      'select/Icon',
      'select/ItemIndicator',
      'select/ScrollDownArrow',
      'select/ScrollUpArrow',
    ])
  })

  describe('AC-base-ui-overlay-completion-43: every Table P part of the six is built with the helper and its classes', () => {
    const partsOfTheSix = tableP
      .entries()
      .filter(([part]) =>
        COMPLETION_SUBPATHS.some((subpath) => part.split('.', 1)[0] === topName(subpath)),
      )
      .toArray()

    it.each(partsOfTheSix)('%s takes %j', (part, classes) => {
      const line = declaration(generated, part)
      expect(line).toMatch(/\(\) => wrap(?:Empty|Variant|Size)?Part\(/)
      expect(line).toContain(`, '${classes.join(' ')}')`)
    })

    it('control: a pass-through is not a wrapped part', () => {
      const line = declaration(generated, 'ContextMenu.Portal')
      expect(line).toContain('export const Portal:')
      expect(line).not.toMatch(/wrap(?:Empty|Variant|Size)?Part\(/)
    })
  })

  describe('AC-base-ui-feedback-navigation-46 (extends AC-base-ui-overlay-completion-43): every Table P part of the seven is built with the helper and its classes', () => {
    it('has an index module and a parts module for each of the seven', () => {
      const files = FEEDBACK_SUBPATHS.flatMap((subpath) => [
        `${subpath}/index.ts`,
        `${subpath}/parts.generated.ts`,
      ])
      expect(files).toHaveLength(14)
      expect(files.filter((file) => !generated.has(file))).toEqual([])
    })

    it('begins each of the seven parts modules with the directive', () => {
      const without = FEEDBACK_SUBPATHS.filter(
        (subpath) =>
          !(generated.get(`${subpath}/parts.generated.ts`) ?? '').startsWith("'use client'"),
      )
      expect(without).toEqual([])
    })

    it.each(Object.entries(FEEDBACK_TABLE_P))('%s takes the classes %j', (part, names) => {
      const line = declarationOfTheSeven(generated, part)
      expect(line).toMatch(/\(\) => wrap\w*\(/)
      // The classes, as the set the row names; the order a part lists them in is the roster's.
      const quoted = /, '([^']*)'\)\)\(\)/.exec(line)?.[1] ?? ''
      expect(quoted.split(' ').toSorted(byName)).toEqual(
        names.map((name) => `nave-base-ui-${name}`).toSorted(byName),
      )
    })

    it.each(FEEDBACK_PASS_THROUGHS)('%s is a pass-through, not a wrapped part', (part) => {
      const line = declarationOfTheSeven(generated, part)
      expect(line).toContain(`export const ${part.split('.', 2)[1]}:`)
      expect(line).not.toMatch(/wrap\w*\(/)
    })

    it('control: a wrapped part is not taken for a pass-through, and a pass-through is not taken for a wrapped part', () => {
      const wrapped = declarationOfTheSeven(generated, 'Toast.Root')
      const plain = declarationOfTheSeven(generated, 'Toast.Portal')
      expect(wrapped).toMatch(/wrap\w*\(/)
      expect(plain).not.toMatch(/wrap\w*\(/)
      expect(plain).not.toBe(wrapped)
    })
  })
})

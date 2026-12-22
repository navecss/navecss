/**
 * AC-directive-core-47: under `'error'`, a further problem in the folded report that a source map
 * puts somewhere other than the first problem names its own file, and says why when its position is
 * the processed stylesheet's own. A report whose problems all sit where the first one does keeps
 * the bare `line:column:` layout.
 */
import postcss from 'postcss'
import { describe, expect, it } from 'vitest'

import type { IncomingSourceMap } from '../src/vite-types.ts'

import { MappingsBuilder } from '../src/directive/source-map.ts'
import { navePlugin as navePostcss } from '../src/postcss.ts'
import { runHook } from './helpers/vite-hook.ts'

/**
 * One rule per atom, each `@nave <atom>;` on its own line, in the order given: the name of the
 * `n`th atom (0-based) sits at line `3n + 2`, column 9.
 */
function stylesheet(atoms: readonly string[]): string {
  return atoms.map((atom, i) => `.r${i} {\n  @nave ${atom};\n}\n`).join('')
}

interface Mark {
  /**
  The atom's index in `stylesheet`'s list.
   */
  readonly atom: number
  readonly sourceIndex: number
  readonly line: number
  /**
  0-based, as a source map writes it.
   */
  readonly column: number
}

/**
 * A `mappings` string over `stylesheet(atoms)` with one segment at each marked atom's name and
 * none anywhere else, so an unmarked atom's line is not covered by the map.
 */
function mappingsFor(atoms: readonly string[], marks: readonly Mark[]): string {
  const builder = new MappingsBuilder()
  for (const [i, atom] of atoms.entries()) {
    builder.advance(`.r${i} {\n  @nave `)
    const mark = marks.find((m) => m.atom === i)
    if (mark) builder.mark(mark)
    builder.advance(`${atom};\n}\n`)
  }
  return builder.toMappings()
}

/**
 * The folded report's lines, `Available:` shortened to its prefix.
 */
function linesOf(message: string): string[] {
  return message.split('\n').map((line) => (line.startsWith('Available: ') ? 'Available:' : line))
}

async function viteReport(atoms: readonly string[], map: IncomingSourceMap): Promise<string[]> {
  const run = await runHook({ code: stylesheet(atoms), id: '/proj/app.css', incomingMap: map })
  expect(run.error).toBeDefined()
  return linesOf(run.error!.message)
}

async function postcssReport(
  atoms: readonly string[],
  prev: object | undefined,
): Promise<string[]> {
  const options = prev
    ? { from: '/proj/compiled.css', map: { prev: JSON.stringify(prev), inline: false } }
    : { from: '/proj/compiled.css' }
  let reason: string | undefined
  try {
    await postcss([navePostcss()]).process(stylesheet(atoms), options)
  } catch (error) {
    reason = (error as { reason: string }).reason
  }
  expect(reason).toBeDefined()
  return linesOf(reason!)
}

const NOT_COVERED = 'the source map does not cover it'
const NO_FILE = 'the source map names no file for it'

describe('AC-directive-core-47, Vite: each further problem placed elsewhere names its file and why', () => {
  it('names another file, and the processed file with its reason when outside the map or on a null source', async () => {
    const atoms = ['flx', 'interactve', 'fancyShadow', 'srOnlyy']
    const map = {
      // eslint-disable-next-line unicorn/no-null -- the source map format writes an unnamed source as null
      sources: ['/proj/a.css', '/proj/b.css', null],
      mappings: mappingsFor(atoms, [
        { atom: 0, sourceIndex: 0, line: 3, column: 8 },
        { atom: 1, sourceIndex: 1, line: 2, column: 12 },
        { atom: 3, sourceIndex: 2, line: 1, column: 0 },
      ]),
    }

    const run = await runHook({ code: stylesheet(atoms), id: '/proj/app.css', incomingMap: map })
    expect(run.error!.loc).toEqual({ file: '/proj/a.css', line: 3, column: 8 })
    expect(linesOf(run.error!.message)).toEqual([
      '/proj/a.css:3:9: @nave: unknown atom "flx". Did you mean "flex"?',
      '3 more in this stylesheet:',
      '/proj/b.css:2:13: unknown atom "interactve". Did you mean "interactive"?',
      '/proj/app.css:8:9: unknown atom "fancyShadow". If it is an atom of your own, pass it in the extend option.',
      `(position in /proj/app.css as processed; ${NOT_COVERED})`,
      '/proj/app.css:11:9: unknown atom "srOnlyy". Did you mean "srOnly"?',
      `(position in /proj/app.css as processed; ${NO_FILE})`,
      'Available:',
    ])
  })

  it('puts a processed first problem’s note under it once a further problem names its file', async () => {
    const atoms = ['fancyShadow', 'flx']
    const map = {
      sources: ['/proj/a.css'],
      mappings: mappingsFor(atoms, [{ atom: 1, sourceIndex: 0, line: 3, column: 8 }]),
    }

    expect(await viteReport(atoms, map)).toEqual([
      '/proj/app.css:2:9: @nave: unknown atom "fancyShadow". If it is an atom of your own, pass it in the extend option.',
      `(position in /proj/app.css as processed; ${NOT_COVERED})`,
      '1 more in this stylesheet:',
      '/proj/a.css:3:9: unknown atom "flx". Did you mean "flex"?',
      'Available:',
    ])
  })

  it('names a further problem’s own reason when only the reason differs from the first’s', async () => {
    const atoms = ['flx', 'interactve']
    const map = {
      // eslint-disable-next-line unicorn/no-null -- the source map format writes an unnamed source as null
      sources: ['/proj/a.css', null],
      mappings: mappingsFor(atoms, [{ atom: 0, sourceIndex: 1, line: 3, column: 8 }]),
    }

    expect(await viteReport(atoms, map)).toEqual([
      '/proj/app.css:2:9: @nave: unknown atom "flx". Did you mean "flex"?',
      `(position in /proj/app.css as processed; ${NO_FILE})`,
      '1 more in this stylesheet:',
      '/proj/app.css:5:9: unknown atom "interactve". Did you mean "interactive"?',
      `(position in /proj/app.css as processed; ${NOT_COVERED})`,
    ])
  })

  it('keeps a further problem in the first one’s file, mapped the same way, bare', async () => {
    const atoms = ['flx', 'itemCenter']
    const map = {
      sources: ['/proj/a.css'],
      mappings: mappingsFor(atoms, [
        { atom: 0, sourceIndex: 0, line: 3, column: 8 },
        { atom: 1, sourceIndex: 0, line: 7, column: 8 },
      ]),
    }

    expect(await viteReport(atoms, map)).toEqual([
      '/proj/a.css:3:9: @nave: unknown atom "flx". Did you mean "flex"?',
      '1 more in this stylesheet:',
      '7:9: unknown atom "itemCenter". Did you mean "itemsCenter"?',
    ])
  })

  it('names every further problem’s file once one is placed elsewhere, its own file included', async () => {
    const atoms = ['flx', 'interactve', 'itemCenter']
    const map = {
      sources: ['/proj/a.css', '/proj/b.css'],
      mappings: mappingsFor(atoms, [
        { atom: 0, sourceIndex: 0, line: 3, column: 8 },
        { atom: 1, sourceIndex: 1, line: 2, column: 12 },
        { atom: 2, sourceIndex: 0, line: 7, column: 8 },
      ]),
    }

    expect(await viteReport(atoms, map)).toEqual([
      '/proj/a.css:3:9: @nave: unknown atom "flx". Did you mean "flex"?',
      '2 more in this stylesheet:',
      '/proj/b.css:2:13: unknown atom "interactve". Did you mean "interactive"?',
      '/proj/a.css:7:9: unknown atom "itemCenter". Did you mean "itemsCenter"?',
    ])
  })

  it('keeps a build with no source map as it was: bare lines and one closing note', async () => {
    const run = await runHook({ code: stylesheet(['flx', 'srOnlyy']), id: '/proj/app.css' })

    expect(linesOf(run.error!.message)).toEqual([
      '/proj/app.css:2:9: @nave: unknown atom "flx". Did you mean "flex"?',
      '1 more in this stylesheet:',
      '5:9: unknown atom "srOnlyy". Did you mean "srOnly"?',
      '(position in /proj/app.css as processed; no source map)',
    ])
  })
})

describe('AC-directive-core-47, PostCSS with a previous source map', () => {
  it('names another file, and the processed file with its reason when outside the map', async () => {
    const atoms = ['flx', 'interactve', 'srOnlyy']
    const prev = {
      version: 3,
      sources: ['a.scss', 'b.scss'],
      names: [],
      mappings: mappingsFor(atoms, [
        { atom: 0, sourceIndex: 0, line: 1, column: 0 },
        { atom: 1, sourceIndex: 1, line: 10, column: 4 },
      ]),
    }

    expect(await postcssReport(atoms, prev)).toEqual([
      '@nave: unknown atom "flx". Did you mean "flex"?',
      '2 more in this stylesheet:',
      '/proj/b.scss:10:5: unknown atom "interactve". Did you mean "interactive"?',
      '/proj/compiled.css:8:9: unknown atom "srOnlyy". Did you mean "srOnly"?',
      `(position in /proj/compiled.css as processed; ${NOT_COVERED})`,
    ])
  })

  it('puts a processed first problem’s note under it once a further problem names its file', async () => {
    const atoms = ['flx', 'interactve']
    const prev = {
      version: 3,
      sources: ['b.scss'],
      names: [],
      mappings: mappingsFor(atoms, [{ atom: 1, sourceIndex: 0, line: 10, column: 4 }]),
    }

    expect(await postcssReport(atoms, prev)).toEqual([
      '@nave: unknown atom "flx". Did you mean "flex"?',
      `(position in /proj/compiled.css as processed; ${NOT_COVERED})`,
      '1 more in this stylesheet:',
      '/proj/b.scss:10:5: unknown atom "interactve". Did you mean "interactive"?',
    ])
  })

  it('reports a further problem the map sends past the end of its sources instead of failing', async () => {
    const atoms = ['flx', 'interactve']
    const prev = {
      version: 3,
      sources: ['a.scss'],
      names: [],
      mappings: mappingsFor(atoms, [
        { atom: 0, sourceIndex: 0, line: 1, column: 0 },
        { atom: 1, sourceIndex: 1, line: 2, column: 0 },
      ]),
    }

    expect(await postcssReport(atoms, prev)).toEqual([
      '@nave: unknown atom "flx". Did you mean "flex"?',
      '1 more in this stylesheet:',
      '/proj/compiled.css:5:9: unknown atom "interactve". Did you mean "interactive"?',
      `(position in /proj/compiled.css as processed; ${NO_FILE})`,
    ])
  })

  it('keeps a further problem mapped to the first one’s file bare, at its mapped position', async () => {
    const atoms = ['flx', 'itemCenter']
    const prev = {
      version: 3,
      sources: ['a.scss'],
      names: [],
      mappings: mappingsFor(atoms, [
        { atom: 0, sourceIndex: 0, line: 1, column: 0 },
        { atom: 1, sourceIndex: 0, line: 4, column: 2 },
      ]),
    }

    expect(await postcssReport(atoms, prev)).toEqual([
      '@nave: unknown atom "flx". Did you mean "flex"?',
      '1 more in this stylesheet:',
      '4:3: unknown atom "itemCenter". Did you mean "itemsCenter"?',
    ])
  })

  it('keeps a build with no previous map as it was', async () => {
    expect(await postcssReport(['flx', 'srOnlyy'], undefined)).toEqual([
      '@nave: unknown atom "flx". Did you mean "flex"?',
      '1 more in this stylesheet:',
      '5:9: unknown atom "srOnlyy". Did you mean "srOnly"?',
    ])
  })
})

describe('AC-directive-core-47, PostCSS with no source map', () => {
  it('names each further problem’s own file when the problems were read from two files', async () => {
    // postcss-import's shape: the imported file is parsed with its own Input, its rules inserted.
    const a = postcss.parse('.a {\n  @nave flx;\n}\n', { from: '/proj/a.css' })
    const b = postcss.parse('.b {\n  color: red;\n}\n.c {\n  @nave interactve;\n}\n', {
      from: '/proj/b.css',
    })
    a.append(b.nodes)
    let reason: string | undefined
    try {
      await postcss([navePostcss()]).process(a, { from: '/proj/a.css' })
    } catch (error) {
      reason = (error as { reason: string }).reason
    }

    expect(linesOf(reason!)).toEqual([
      '@nave: unknown atom "flx". Did you mean "flex"?',
      '(position in /proj/a.css as processed; no source map)',
      '1 more in this stylesheet:',
      '/proj/b.css:5:9: unknown atom "interactve". Did you mean "interactive"?',
      '(position in /proj/b.css as processed; no source map)',
    ])
  })

  it('prints a further problem with no source as its own file name, with no position', async () => {
    const adder = {
      postcssPlugin: 'adder',
      Once(root: postcss.Root) {
        root.append(
          postcss
            .rule({ selector: '.gen' })
            .append(postcss.atRule({ name: 'nave', params: 'interactve' })),
        )
      },
    }
    let reason: string | undefined
    try {
      await postcss([adder, navePostcss()]).process(
        '.a {\n  @nave flx;\n  @nave hiden;\n  @nave truncte;\n  @nave justifyBetwen;\n}\n',
        { from: '/proj/a.css' },
      )
    } catch (error) {
      reason = (error as { reason: string }).reason
    }
    expect(linesOf(reason!)).toEqual([
      '@nave: unknown atom "flx". Did you mean "flex"?',
      '(position in /proj/a.css as processed; no source map)',
      '4 more in this stylesheet:',
      '/proj/a.css:3:9: unknown atom "hiden". Did you mean "hidden"?',
      '(position in /proj/a.css as processed; no source map)',
      '/proj/a.css:4:9: unknown atom "truncte". Did you mean "truncate"?',
      '(position in /proj/a.css as processed; no source map)',
      '/proj/a.css:5:9: unknown atom "justifyBetwen". Did you mean "justifyBetween"?',
      '(position in /proj/a.css as processed; no source map)',
      '<css input>: unknown atom "interactve". Did you mean "interactive"?',
    ])
  })

  it('tells a further problem with no source from real ones by no coordinates and no note, in a file-less input', async () => {
    const adder = {
      postcssPlugin: 'adder',
      Once(root: postcss.Root) {
        root.append(
          postcss
            .rule({ selector: '.gen' })
            .append(postcss.atRule({ name: 'nave', params: 'interactve' })),
        )
      },
    }
    let reason: string | undefined
    try {
      await postcss([adder, navePostcss()]).process(
        '.a { @nave flx; @nave hiden; @nave truncte; }\n',
        { from: undefined },
      )
    } catch (error) {
      reason = (error as { reason: string }).reason
    }

    expect(linesOf(reason!)).toEqual([
      '@nave: unknown atom "flx". Did you mean "flex"?',
      '(position in <css input> as processed; no source map)',
      '3 more in this stylesheet:',
      '<css input>:1:23: unknown atom "hiden". Did you mean "hidden"?',
      '(position in <css input> as processed; no source map)',
      '<css input>:1:36: unknown atom "truncte". Did you mean "truncate"?',
      '(position in <css input> as processed; no source map)',
      '<css input>: unknown atom "interactve". Did you mean "interactive"?',
    ])
  })

  it('prints a first problem with no source with no note, and the real ones after it with theirs', async () => {
    const adder = {
      postcssPlugin: 'adder',
      Once(root: postcss.Root) {
        for (const params of ['interactve', 'srOnlyy']) {
          root.prepend(
            postcss.rule({ selector: '.gen' }).append(postcss.atRule({ name: 'nave', params })),
          )
        }
      },
    }
    let reason: string | undefined
    try {
      await postcss([adder, navePostcss()]).process('.a {\n  @nave flx;\n  @nave hiden;\n}\n', {
        from: '/proj/a.css',
      })
    } catch (error) {
      reason = (error as { reason: string }).reason
    }

    expect(linesOf(reason!)).toEqual([
      '@nave: unknown atom "srOnlyy". Did you mean "srOnly"?',
      '3 more in this stylesheet:',
      '<css input>: unknown atom "interactve". Did you mean "interactive"?',
      '/proj/a.css:2:9: unknown atom "flx". Did you mean "flex"?',
      '(position in /proj/a.css as processed; no source map)',
      '/proj/a.css:3:9: unknown atom "hiden". Did you mean "hidden"?',
      '(position in /proj/a.css as processed; no source map)',
    ])
  })

  it('prints every problem with no source as its own file name when none has a position', async () => {
    const adder = {
      postcssPlugin: 'adder',
      Once(root: postcss.Root) {
        for (const params of ['interactve', 'flx']) {
          root.append(
            postcss.rule({ selector: '.gen' }).append(postcss.atRule({ name: 'nave', params })),
          )
        }
      },
    }
    let reason: string | undefined
    try {
      await postcss([adder, navePostcss()]).process('.a {\n  color: red;\n}\n', {
        from: '/proj/a.css',
      })
    } catch (error) {
      reason = (error as { reason: string }).reason
    }

    expect(linesOf(reason!)).toEqual([
      '@nave: unknown atom "interactve". Did you mean "interactive"?',
      '1 more in this stylesheet:',
      '<css input>: unknown atom "flx". Did you mean "flex"?',
    ])
  })
})

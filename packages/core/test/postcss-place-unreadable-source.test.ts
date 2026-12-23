/**
 * AC-directive-core-17, AC-directive-core-47: what the PostCSS plugin says when PostCSS cannot
 * work a place out of a previous source map for another reason than a source the map does not
 * name, and what a warning's node does where the plugin has to stand in for the one in the tree.
 */
import type { Declaration, Root, Warning } from 'postcss'

import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  failure,
  FLX,
  inlineMap,
  mapInto,
  NOTE,
  ONE_PROBLEM,
  printed,
  processed,
  raised,
  type RunOptions,
  UNNAMED,
} from './helpers/postcss-problem.ts'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

/**
 * What the error, the PostCSS warning and the printed line say about `ONE_PROBLEM`.
 */
async function everywhere(run: RunOptions): Promise<string[]> {
  const error = await failure(ONE_PROBLEM, run)
  const warnings = await raised(ONE_PROBLEM, run)
  const lines = await printed(ONE_PROBLEM, run)
  return [error.message, ...warnings, ...lines]
}

/**
 * The same three, saying `FLX` at `place`, followed by `after`.
 */
function sayingAt(place: string, after = ''): string[] {
  const line = `${place}: ${FLX}${after}`
  return [`postcss-nave: ${line}`, `postcss-nave: ${line}`, line]
}

/**
 * A plugin that makes the previous map's `sourceContentFor` throw, as source-map-js 1.2 does for
 * an index map that names `source` and carries no content for it.
 */
function withoutContentOf(source: string): NonNullable<RunOptions['before']>[number] {
  return {
    postcssPlugin: 'without-content',
    Once(root: Root) {
      const consumer = root.source!.input.map.consumer()
      consumer.sourceContentFor = () => {
        throw new Error(`"${source}" is not in the SourceMap.`)
      }
    },
  }
}

/**
 * `source` alone in a section of an index map.
 */
function indexMapOf(source: unknown): object {
  return { version: 3, sections: [{ offset: { line: 0, column: 0 }, map: mapInto([source], 0) }] }
}

describe('AC-directive-core-17: a source whose content the map cannot be asked for', () => {
  // Writing the output map asks for the content too. From source-map-js 1.3 on, leaving contents
  // out stops that; on 1.2.1 it still asks and throws, with or without Nave.
  const map = { sourcesContent: false }

  it('is still named, at its mapped place', async () => {
    const run = { prev: indexMapOf('a.scss'), map, before: [withoutContentOf('a.scss')] }

    expect(await everywhere(run)).toEqual(sayingAt('/proj/a.scss:7:3'))
  })

  it('gets the note when the map lists it as null', async () => {
    const run = { prev: indexMapOf(UNNAMED), map, before: [withoutContentOf('null')] }

    expect(await everywhere(run)).toEqual(sayingAt('/proj/compiled.css:2:9', `\n${NOTE}`))
  })
})

describe('AC-directive-core-17: a source that cannot be made into a path', () => {
  it.each(['file://server/share/a.scss', 'a%2Fb.scss', 'http://[bad'])(
    'is named as the map writes it: %s',
    async (source) => {
      expect(await everywhere({ prev: mapInto([source], 0) })).toEqual(sayingAt(`${source}:7:3`))
    },
  )
})

describe('AC-directive-core-17: a map that cannot be read', () => {
  it('is treated as one that does not cover the position when its mappings are corrupt', async () => {
    const prev = { version: 3, sources: ['a.scss'], names: [], mappings: ';!!!!' }
    // PostCSS itself reads the previous map when it writes the output map, and fails on this one
    // unless nothing is left to write.
    const emptier = {
      postcssPlugin: 'emptier',
      OnceExit(root: Root) {
        root.removeAll()
      },
    }

    expect(await everywhere({ prev, before: [emptier] })).toEqual(
      sayingAt('/proj/compiled.css:2:9'),
    )
  })

  it('reads a null source past the line some servers put ahead of a map', async () => {
    const prev = `)]}'\n${JSON.stringify(mapInto([UNNAMED], 0))}`

    expect(await everywhere({ prev })).toEqual(sayingAt('/proj/compiled.css:2:9', `\n${NOTE}`))
  })

  it('reads the same map from an inline comment', async () => {
    const css = `${ONE_PROBLEM}${inlineMap(mapInto([UNNAMED], 0))}`

    expect(await raised(css)).toEqual([`postcss-nave: /proj/compiled.css:2:9: ${FLX}\n${NOTE}`])
  })
})

describe('AC-directive-core-17: the node of a warning in a place the map names no file for', () => {
  const ORDER = '.x {\n  @nave hideDesktopUp;\n  display: flex;\n}'
  const AHEAD = '.x {\n  @nave hideDesktopUp;\n  '

  async function orderWarning(): Promise<{ declaration: Declaration; warning: Warning }> {
    const result = await processed(ORDER, { prev: mapInto([UNNAMED], 0, {}, AHEAD) })
    let declaration: Declaration | undefined
    ;(result.root as Root).walkDecls('display', (found) => {
      declaration = found
    })
    const [warning] = result.warnings()
    return { declaration: declaration!, warning: warning! }
  }

  it('is cloned and serialised as the declaration it stands for', async () => {
    const { declaration, warning } = await orderWarning()
    const node = warning.node as Declaration

    expect(node.clone()).toMatchObject({ type: 'decl', prop: 'display', value: 'flex' })
    expect(Object.keys(node.toJSON())).toEqual(Object.keys(declaration.toJSON()))
    expect(String(warning)).toContain('postcss-nave: /proj/compiled.css:3:3: ')
  })

  it('takes the declaration out of its rule when it is removed', async () => {
    const { declaration, warning } = await orderWarning()
    const rule = declaration.parent!

    warning.node.remove()

    expect(rule.nodes).not.toContain(declaration)
    expect(declaration.parent).toBeUndefined()
  })
})

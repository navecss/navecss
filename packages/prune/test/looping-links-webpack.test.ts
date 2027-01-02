/**
 * What the plugin `withNave()` adds to webpack does for a stylesheet that declares a directory with
 * links that loop: webpack would follow them until an array is full, so it is told not to record the
 * stylesheet, before it reads a directory for it. The hooks are stand-ins, the folders and links are
 * on disk. `test/build/looping-links.test.ts` runs it on webpack itself.
 */
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { WebpackRow } from './helpers/looping-webpack-rows.ts'

import { HANDOFF_VARIABLE } from '../src/handoff.ts'
import { linkToFolder } from './helpers/folder-links.ts'
import { keptWith, standInWebpack } from './helpers/looping-links-webpack.ts'
import { LOOPING_PROJECTS } from './helpers/looping-links.ts'
import { loopingProject } from './helpers/looping-messages.ts'
import { MARKED, UNTOUCHED, WEBPACK_ROWS } from './helpers/looping-webpack-rows.ts'
import { makeProject, registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()

// `withNave()` sets it; the isolation above puts it back as it was.
beforeEach(() => {
  vi.stubEnv(HANDOFF_VARIABLE, undefined)
})

const { a, m, p } = LOOPING_PROJECTS

describe('a stylesheet that declares the project', () => {
  it.each(Object.entries<WebpackRow>(WEBPACK_ROWS))(
    'AC-nextjs-used-atoms-48: row %s: $1.what',
    (_name, { expected, run }) => {
      expect(run()).toEqual(expected)
    },
  )

  it('AC-nextjs-used-atoms-48: row elsewhere: a loop below another directory it declares only: it is marked', () => {
    const { dir } = loopingProject(m)
    const webpack = standInWebpack(dir)

    expect(webpack.build([dir])).toEqual(UNTOUCHED)
    expect(webpack.build([dir, path.join(dir, '../../shared')])).toEqual(MARKED)
  })

  it('AC-nextjs-used-atoms-48: row no loop: taken from the cache, it is not touched', () => {
    const { dir } = loopingProject(p)
    const kept = keptWith([dir])

    expect(standInWebpack(dir).take(kept)).toBe(1)
    expect(kept.buildInfo?.cacheable).toBe(true)
  })

  it('AC-nextjs-used-atoms-48: a link whose name starts with a dot does not count: it is not touched', () => {
    const { dir } = makeProject({ 'components/card.jsx': '' })
    linkToFolder(dir, 'components/.back', 'components')

    expect(standInWebpack(dir).build([dir])).toEqual(UNTOUCHED)
  })

  it('AC-nextjs-used-atoms-48: links that meet in one folder and do not loop: it is not touched', () => {
    const { dir } = makeProject({ 'one/in/note.txt': '', 'two/note.txt': '' })
    for (const place of ['one/two', 'one/in/two', 'three']) linkToFolder(dir, place, 'two')

    expect(standInWebpack(dir).build([dir])).toEqual(UNTOUCHED)
  })

  it.each([['cache'], ['thisCompilation']] as const)(
    'AC-nextjs-used-atoms-48: row hook missing: a compiler without the hook %s: nothing throws, and the stylesheet is marked when built',
    (missing) => {
      const { dir } = loopingProject(a)

      expect(standInWebpack(dir, { missing: [missing] }).build([dir])).toEqual(MARKED)
    },
  )
})

describe('what is left alone', () => {
  it('AC-nextjs-used-atoms-48: row nothing kept: nothing throws, and webpack is called back once', () => {
    const { dir } = loopingProject(a)
    const webpack = standInWebpack(dir)

    // eslint-disable-next-line unicorn/no-null -- webpack's cache gives `null` when it kept nothing
    for (const kept of [null, undefined, {}, { buildInfo: { cacheable: true } }]) {
      expect(webpack.take(kept)).toBe(1)
    }
  })

  it('AC-nextjs-used-atoms-48: row not ours: a module that declares the looping directory and not the project, built and taken from the cache', () => {
    const { dir } = loopingProject(a)
    const webpack = standInWebpack(dir)
    const components = path.join(dir, 'components')
    const kept = keptWith([components])

    expect(webpack.build([components])).toEqual(UNTOUCHED)
    expect(webpack.take(kept)).toBe(1)
    expect(kept.buildInfo?.cacheable).toBe(true)
  })

  it('AC-nextjs-used-atoms-48: row frozen: a stylesheet whose record cannot be written: nothing throws, and webpack is called back', () => {
    const { dir } = loopingProject(a)
    const webpack = standInWebpack(dir)
    const { buildInfo } = keptWith([dir])

    expect(() => webpack.build([dir], { isFrozen: true })).not.toThrow()
    expect(webpack.take({ buildInfo: Object.freeze(buildInfo!) })).toBe(1)
  })
})

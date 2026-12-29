/**
 * `@navecss/prune/postcss` with Tailwind CSS 4's `@tailwindcss/postcss` in the list: listed first,
 * it expands and records what it does without Tailwind; listed last, it records each directive
 * Tailwind removed and declares the PostCSS config, so the build runs the stylesheet again once
 * the order is corrected (AC-nave-beside-tailwind-01, -03, -05, -06 and -07). Core's test of the
 * same name runs the same stylesheets.
 */
import type { AcceptedPlugin, Result } from 'postcss'

import { navePlugin } from '@navecss/core/postcss'
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'
import { describe, expect, it, vi } from 'vitest'

import type { SheetRecord } from '../src/record.ts'
import type { PipelineOptions } from './helpers/plugin-run.ts'
import type { Project } from './helpers/project.ts'

import {
  LINE_COMMENTS,
  linkTailwindInto,
  LOST_SHEET,
  PROBLEM_SHEET,
  SHAPE_ROWS,
  SHEET_DIR,
  tailwind,
  themeWriter,
  TRIGGER,
  TRIGGER_ROWS,
  unsourced,
} from '../../core/test/helpers/beside-tailwind.ts'
import { isEquivalent } from '../../core/test/helpers/css-equivalence.ts'
import { STATEMENT } from '../../core/test/helpers/layer-order-statement-rows.ts'
import { capturePrinted, makeProject, registerIsolation } from './helpers/plugin-fixtures.ts'
import { freshPrunePlugin, runSheets } from './helpers/plugin-run.ts'

registerIsolation()

const SHEET = 'app/globals.css'

/**
 * A project whose stylesheets can import Tailwind, and name the modules the shared rows name.
 */
function tailwindProject(files: Record<string, string> = {}, name?: string): Project {
  const modules = ['config.mjs', 'plugin.mjs'].map((file): [string, string] => [
    `app/${file}`,
    readFileSync(path.join(SHEET_DIR, file), 'utf8'),
  ])
  const project = makeProject({ ...Object.fromEntries(modules), ...files }, name)
  linkTailwindInto(project.dir)
  return project
}

/**
 * The result of one stylesheet that is not on disk, in a project of its own unless one is given.
 */
async function processed(
  css: string,
  run: PipelineOptions,
  project = tailwindProject(),
): Promise<Result> {
  const [result] = await runSheets(project, [{ css, file: SHEET }], run)
  return result!
}

/**
 * What Tailwind makes of `css` once core's plugin alone has run.
 */
async function expectedOf(css: string): Promise<string> {
  const from = path.join(tailwindProject().dir, SHEET)
  const expanded = await postcss([navePlugin()]).process(css, { from })
  const { css: expected } = await postcss([tailwind()]).process(expanded.css, { from })
  return expected
}

/**
 * What the plugin recorded of the one stylesheet of a project.
 */
function sheetRecordOf(project: Project): SheetRecord {
  const cache = path.join(project.dir, '.next/cache/navecss-prune-sheets')
  const records = readdirSync(cache).map(
    (file) => JSON.parse(readFileSync(path.join(cache, file), 'utf8')) as SheetRecord,
  )
  const [record] = records
  if (record === undefined || records.length > 1) throw new Error('expected one record')
  return record
}

describe('AC-nave-beside-tailwind-01: prune listed first expands @nave in a stylesheet Tailwind compiles', () => {
  it.each([...TRIGGER_ROWS, ...SHAPE_ROWS])(
    'AC-nave-beside-tailwind-01: row %s: %j',
    async (_name, css) => {
      const expected = await expectedOf(css)
      const { css: actual } = await processed(css, { after: [tailwind()] })

      expect(isEquivalent(actual, expected), actual).toBe(true)
    },
  )
})

describe('AC-nave-beside-tailwind-03: prune listed first records what it records without Tailwind', () => {
  it.each(['error', 'warn', 'ignore'] as const)(
    'AC-nave-beside-tailwind-03: under %s',
    async (onUnknown) => {
      const alone = tailwindProject()
      const beside = tailwindProject()
      await processed(PROBLEM_SHEET, { options: { onUnknown } }, alone)
      await processed(PROBLEM_SHEET, { options: { onUnknown }, after: [tailwind()] }, beside)
      const { problems, warnings } = sheetRecordOf(alone)

      expect([problems.length, warnings.length]).toEqual(
        { error: [4, 0], warn: [0, 4], ignore: [0, 0] }[onUnknown],
      )
      expect(sheetRecordOf(beside)).toEqual(sheetRecordOf(alone))
    },
  )
})

const LAST =
  '@nave: Tailwind CSS removed this directive before Nave could expand it. List @navecss/prune/postcss before @tailwindcss/postcss in your PostCSS config.'
const FOUND = [
  { file: SHEET, line: 3, column: 3, text: LAST },
  { file: SHEET, line: 6, column: 3, text: LAST },
]

describe('AC-nave-beside-tailwind-05 and -06: prune listed after Tailwind records each directive Tailwind removed', () => {
  it.each([
    ['error', FOUND, []],
    ['warn', [], FOUND],
    ['ignore', [], []],
  ] as const)(
    'AC-nave-beside-tailwind-06: under %s, with a hand-off',
    async (onUnknown, problems, warnings) => {
      const project = tailwindProject()
      await processed(LOST_SHEET, { options: { onUnknown }, before: [tailwind()] }, project)

      expect(sheetRecordOf(project)).toMatchObject({ problems, warnings, hasDirective: true })
    },
  )

  it('AC-nave-beside-tailwind-06: with no hand-off, each is printed once', async () => {
    const printed = capturePrinted()
    const project = tailwindProject()
    await processed(LOST_SHEET, { options: false, before: [tailwind()] }, project)
    const lines = printed().filter((line) => line.includes(LAST))

    expect(lines.map((line) => line.slice(line.indexOf(SHEET)))).toEqual(
      FOUND.map(({ file, line, column, text }) => `${file}:${line}:${column}: ${text}`),
    )
  })

  it.each<[string, PipelineOptions, string]>([
    ['a Nave plugin ahead of Tailwind', { before: [navePlugin(), tailwind()] }, LOST_SHEET],
    ['a stylesheet Tailwind leaves alone', { before: [tailwind()] }, '.a { @nave flex; }'],
    [
      'the word in a comment, a string and a selector',
      { before: [tailwind()] },
      TRIGGER + String.raw`/* @nave x; */ .a { content: "@nave x;" } .\@nave { color: red }`,
    ],
  ])('AC-nave-beside-tailwind-05: %s: nothing is recorded', async (_name, run, css) => {
    const project = tailwindProject()
    await processed(css, run, project)

    expect(sheetRecordOf(project)).toMatchObject({ problems: [], warnings: [], failures: [] })
  })

  it('AC-nave-beside-tailwind-05: the stylesheet is read by the syntax the list uses', async () => {
    const project = tailwindProject()
    const css = `${TRIGGER}// @nave x;\n.a { @nave flex; }`
    await processed(css, { before: [tailwind()], syntax: LINE_COMMENTS }, project)

    expect(sheetRecordOf(project).problems).toEqual([
      { file: SHEET, line: 3, column: 6, text: LAST },
    ])
  })

  it('AC-nave-beside-tailwind-05: the stylesheet is read by the parser the list uses', async () => {
    const project = tailwindProject()
    const css = `${TRIGGER}// @nave x;\n.a { @nave flex; }`
    await processed(css, { before: [tailwind()], parser: LINE_COMMENTS }, project)

    expect(sheetRecordOf(project).problems).toEqual([
      { file: SHEET, line: 3, column: 6, text: LAST },
    ])
  })

  it('AC-nave-beside-tailwind-05: the stylesheet is read by a parser given as a function', async () => {
    const project = tailwindProject()
    const css = `${TRIGGER}// @nave x;\n.a { @nave flex; }`
    await processed(css, { before: [tailwind()], parser: LINE_COMMENTS.parse! }, project)

    expect(sheetRecordOf(project).problems).toEqual([
      { file: SHEET, line: 3, column: 6, text: LAST },
    ])
  })

  it('AC-nave-beside-tailwind-05: a directive is recorded when only another plugin gave Tailwind something to compile', async () => {
    const project = tailwindProject()
    await processed('.a { @nave flex; }', { before: [themeWriter, tailwind()] }, project)

    expect(sheetRecordOf(project).problems).toEqual([
      { file: SHEET, line: 1, column: 6, text: LAST },
    ])
  })

  it('AC-nave-beside-tailwind-05: a root with no source records nothing and fails nothing', async () => {
    const project = tailwindProject()
    await processed(LOST_SHEET, { before: [tailwind(), unsourced] }, project)

    expect(sheetRecordOf(project)).toMatchObject({ problems: [], warnings: [], failures: [] })
  })

  it('AC-nave-beside-tailwind-05: a lost directive is recorded beside one with a block, which Tailwind keeps, and ahead of it', async () => {
    const project = tailwindProject()
    const css = `${TRIGGER}.b { @nave flex { color: red } }\n.a { @nave flex; }`
    await processed(css, { before: [tailwind()] }, project)

    expect(sheetRecordOf(project).problems).toEqual([
      { file: SHEET, line: 3, column: 6, text: LAST },
      {
        file: SHEET,
        line: 2,
        column: 6,
        text: '@nave: a directive with a {} block is not supported',
      },
    ])
  })
})

const CONFIG = 'export default { plugins: {} }\n'

/**
 * The files the dependency messages of a stylesheet name, relative to the project directory.
 */
async function declaredBy(
  project: Project,
  run: PipelineOptions,
  css = LOST_SHEET,
): Promise<string[]> {
  const { messages, opts } = await processed(css, run, project)
  return messages
    .filter(({ type, parent }) => type === 'dependency' && parent === opts.from)
    .map((message) => path.relative(project.dir, message.file as string))
    .filter((file) => !file.includes('node_modules') && !file.startsWith('app/'))
}

describe('AC-nave-beside-tailwind-06: the PostCSS config is declared, so correcting the order runs the stylesheet again', () => {
  const lost = { before: [tailwind()] }

  it('AC-nave-beside-tailwind-06: row a: postcss.config.mjs, and not a package.json with no postcss key', async () => {
    const project = tailwindProject()

    expect(await declaredBy(project, lost)).toEqual(['postcss.config.mjs'])
  })

  it('AC-nave-beside-tailwind-06: row b: .postcssrc.json', async () => {
    const project = tailwindProject({ '.postcssrc.json': '{}' })
    rmSync(path.join(project.dir, 'postcss.config.mjs'))

    expect(await declaredBy(project, lost)).toEqual(['.postcssrc.json'])
  })

  it('AC-nave-beside-tailwind-06: row c: a package.json with a postcss key', async () => {
    const project = tailwindProject({ 'package.json': JSON.stringify({ postcss: {} }) })
    rmSync(path.join(project.dir, 'postcss.config.mjs'))

    expect(await declaredBy(project, lost)).toEqual(['package.json'])
  })

  it('AC-nave-beside-tailwind-06: row d: the config of the nearest folder above', async () => {
    const project = tailwindProject({}, 'apps/web')
    rmSync(path.join(project.dir, 'postcss.config.mjs'))
    const root = path.resolve(project.dir, '../..')
    writeFileSync(path.join(root, 'postcss.config.mjs'), CONFIG)

    expect(await declaredBy(project, { ...lost, root })).toEqual(['../../postcss.config.mjs'])
  })

  it('AC-nave-beside-tailwind-06: a config outside the root is not declared', async () => {
    const project = tailwindProject({}, 'apps/web')
    rmSync(path.join(project.dir, 'postcss.config.mjs'))
    writeFileSync(path.resolve(project.dir, '../../postcss.config.mjs'), CONFIG)

    expect(await declaredBy(project, lost)).toEqual([])
  })

  it('AC-nave-beside-tailwind-06: with no hand-off, the config beside next.config in the working directory', async () => {
    capturePrinted()
    const project = tailwindProject()
    vi.spyOn(process, 'cwd').mockReturnValue(project.dir)
    const run = { ...lost, options: false } as const

    expect(await declaredBy(project, run)).toEqual(['postcss.config.mjs'])
    rmSync(path.join(project.dir, 'next.config.ts'))
    expect(await declaredBy(project, run)).toEqual([])
  })

  it('AC-nave-beside-tailwind-06: with no hand-off and the order correct, no config is declared', async () => {
    capturePrinted()
    const project = tailwindProject()
    vi.spyOn(process, 'cwd').mockReturnValue(project.dir)
    const css = `${TRIGGER}.a { @nave flex; }`

    expect(await declaredBy(project, { after: [tailwind()], options: false }, css)).toEqual([])
  })

  it('AC-nave-beside-tailwind-06: under ignore, the config is still declared', async () => {
    const project = tailwindProject()

    expect(await declaredBy(project, { ...lost, options: { onUnknown: 'ignore' } })).toEqual([
      'postcss.config.mjs',
    ])
  })

  it('AC-nave-beside-tailwind-06: a package.json with a postcss key is declared beside a config file', async () => {
    const project = tailwindProject({ 'package.json': JSON.stringify({ postcss: {} }) })
    const declared = await declaredBy(project, lost)

    expect(declared.toSorted((a, b) => a.localeCompare(b))).toEqual([
      'package.json',
      'postcss.config.mjs',
    ])
  })

  it('AC-nave-beside-tailwind-06: with the order correct, no config is declared', async () => {
    const project = tailwindProject()
    const css = `${TRIGGER}.a { @nave flex; }`

    expect(await declaredBy(project, { after: [tailwind()] }, css)).toEqual([])
  })

  it('AC-nave-beside-tailwind-06: a stylesheet whose text cannot be read again gives no report and no throw', async () => {
    const create = await freshPrunePlugin()
    const printed = capturePrinted()
    const root = postcss.parse(TRIGGER, { from: path.join(SHEET_DIR, 'unreadable.css') })
    ;(root.source!.input as { css: string }).css = '.a { @nave flex;'
    const list: AcceptedPlugin[] = [tailwind(), create()]

    await expect(
      postcss(list).process(root, { from: root.source!.input.file! }),
    ).resolves.toBeDefined()
    expect(printed().join('\n')).not.toMatch(/removed this directive|stopped without/)
  })
})

describe('AC-nave-beside-tailwind-07: nothing else moves', () => {
  it('AC-nave-beside-tailwind-07: the order statement is written once, first', async () => {
    const css = `@reference 'tailwindcss';\n@layer components.consumer { .a { @nave flex; } }`
    const result = await processed(css, { after: [tailwind()] })

    expect(result.css.split(STATEMENT)).toHaveLength(2)
    // Tailwind opens its output with its own licence comment.
    expect(result.css.replace(/^\s*\/\*[^]*?\*\/\s*/, '').startsWith(STATEMENT)).toBe(true)
  })
})

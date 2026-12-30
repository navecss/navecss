import type { Message } from 'postcss'

import { existsSync, rmSync, statSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Project } from './helpers/project.ts'

import { absoluteLinks, declaredFiles, declaredTwice, isHeld } from './helpers/declared-files.ts'
import { atomsIn } from './helpers/layer.ts'
import { makeProject, pageCalling, registerIsolation } from './helpers/plugin-fixtures.ts'
import { runAtomic } from './helpers/plugin-run.ts'
import { recordOf } from './helpers/project.ts'

registerIsolation()

const OK_LIB = {
  'package.json': JSON.stringify({
    name: 'ok-lib',
    version: '1.0.0',
    type: 'module',
    main: 'index.js',
    dependencies: { '@navecss/core': '*' },
  }),
  'index.js': "import { cx } from '@navecss/core/cx'\n\nexport const gapped = cx('gap')\n",
}

/**
 * A project with an about page, a card component reached through the `@/` alias and a dependency
 * that calls `cx`.
 */
function appProject(files: Record<string, string> = {}): Project {
  const project = makeProject({
    'app/page.tsx':
      "import { Card } from '@/components/Card'\n\nexport default function Page() {\n  return <Card />\n}\n",
    'app/about/page.tsx': pageCalling("'flex'"),
    'components/Card.tsx':
      "import { gapped } from 'ok-lib'\n\nexport function Card() {\n  return <div className={gapped} />\n}\n",
    ...files,
  })
  project.install('ok-lib', OK_LIB)
  return project
}

/**
 * The messages of the plugin of one type.
 */
function messagesOf(messages: readonly Message[], type: string): Message[] {
  return messages.filter(
    (message) => message.plugin === 'postcss-nave-prune' && message.type === type,
  )
}

/**
 * The absolute paths the `dependency` messages name, sorted.
 */
function dependencyFiles(messages: readonly Message[]): string[] {
  return messagesOf(messages, 'dependency')
    .map((message) => message.file as string)
    .toSorted((a, b) => a.localeCompare(b))
}

/**
 * Whether `child` lies inside `parent`.
 */
function isInside(parent: string, child: string): boolean {
  const relative = path.relative(parent, child)
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
}

describe('AC-nextjs-used-atoms-04: the plugin declares every file and directory it read', () => {
  it('AC-nextjs-used-atoms-04: dependency messages name the recorded files plus both config files', async () => {
    const project = appProject()
    const { messages } = await runAtomic(project)
    const record = recordOf(project)
    // A file outside the root is recorded and declared to no bundler.
    const recorded = Object.keys(record.files)
      .map((key) => path.join(project.dir, key))
      .filter((file) => isInside(project.dir, file))
    const configs = [
      path.join(project.dir, 'postcss.config.mjs'),
      path.join(project.dir, 'next.config.ts'),
    ]
    const named = dependencyFiles(messages)
    // Control: the files the graph reached are in the record, so the case was reached.
    expect(recorded).toEqual(
      expect.arrayContaining([
        path.join(project.dir, 'app/page.tsx'),
        path.join(project.dir, 'app/about/page.tsx'),
        path.join(project.dir, 'components/Card.tsx'),
        path.join(project.dir, 'node_modules/ok-lib/index.js'),
      ]),
    )
    // The record lists the config files among the files it read, so the messages are exactly the
    // recorded files: both config files are among them.
    expect(recorded).toEqual(expect.arrayContaining(configs))
    expect(named.toSorted((a, b) => a.localeCompare(b))).toEqual(
      [...new Set([...recorded, ...configs])].toSorted((a, b) => a.localeCompare(b)),
    )
  })

  it('AC-nextjs-used-atoms-04: the dependency messages include the resolver config and each package.json the plugin read', async () => {
    const project = appProject()
    const { messages } = await runAtomic(project)
    const recorded = Object.keys(recordOf(project).files)
    const named = dependencyFiles(messages)
    for (const file of ['tsconfig.json', 'package.json', 'node_modules/ok-lib/package.json']) {
      expect(recorded).toContain(file)
      expect(named).toContain(path.join(project.dir, file))
    }
  })

  it.each([
    ['as Turbopack leaves it', {}, ['.well-known']],
    ['as webpack’s callback leaves it', { isBundlerDir: true }, []],
  ])(
    'AC-nextjs-used-atoms-04: dir-dependency messages name the directories the files were selected from, the ones a specifier could have matched in and, for Turbopack, the .well-known of each folder of pages, and no other, with the hand-off %s',
    async (_shape, run, inPages) => {
      const project = appProject()
      const { messages } = await runAtomic(project, [], run)
      const record = recordOf(project)
      const selected = Object.keys(record.directories).map((key) => path.resolve(project.dir, key))
      // A listing is keyed by the path of the stem, with a trailing `*`: its directory is declared.
      const matched = Object.keys(record.listings).map((key) =>
        path.resolve(project.dir, path.posix.dirname(key.slice(0, -1))),
      )
      const ofPages = selected.filter((directory) =>
        /^(?:src\/)?(?:app|pages)(?:\/|$)/u.test(path.relative(project.dir, directory)),
      )
      const byName = ofPages.flatMap((directory) =>
        inPages.map((name) => path.join(directory, name)),
      )
      const expected = [...new Set([...selected, ...matched, ...byName])]
        .filter((directory) => directory === project.dir || isInside(project.dir, directory))
        .toSorted((a, b) => a.localeCompare(b))
      // The project root is both a directory files were selected from and one a specifier could have
      // matched in, so it is named once for each.
      const named = [
        ...new Set(
          messagesOf(messages, 'dir-dependency').map((message) =>
            path.resolve(message.dir as string),
          ),
        ),
      ].toSorted((a, b) => a.localeCompare(b))
      expect(selected).toContain(path.join(project.dir, 'app'))
      // `@/components/Card` could have matched a file beside `Card.tsx`.
      expect(matched).toContain(path.join(project.dir, 'components'))
      expect(named).toEqual(expected)
    },
  )

  it('AC-nextjs-used-atoms-04: no dependency message names a directory', async () => {
    const project = appProject()
    const { messages } = await runAtomic(project)
    const named = dependencyFiles(messages)
    expect(named.length).toBeGreaterThan(0)
    // A declared file that is not there yet (a `package.json` that could be created) is no directory.
    const existing = named.filter((file) => existsSync(file))
    expect(existing.length).toBeGreaterThan(0)
    for (const file of existing) expect(statSync(file).isFile()).toBe(true)
    // Control: directories exist among the declarations, only under the other message type.
    expect(messagesOf(messages, 'dir-dependency').length).toBeGreaterThan(0)
  })

  it('AC-nextjs-used-atoms-04: an extends that names a file beside a directory of the same name declares the file, never the directory', async () => {
    const project = makeProject({
      'tsconfig.json': JSON.stringify({ extends: './base' }),
      'base.json': '{}',
      'base/readme.txt': 'notes\n',
      'app/page.tsx': pageCalling("'flex'"),
    })
    const { messages } = await runAtomic(project)
    const named = dependencyFiles(messages)
    expect(named).toContain(path.join(project.dir, 'base.json'))
    expect(named).not.toContain(path.join(project.dir, 'base'))
    expect(Object.keys(recordOf(project).files)).not.toContain('base')
    const existing = named.filter((name) => existsSync(name))
    for (const file of existing) expect(statSync(file).isFile()).toBe(true)
  })

  it.each([
    ['as Turbopack leaves it', {}, false],
    ['as webpack’s callback leaves it', { isBundlerDir: true }, true],
  ])(
    'AC-nextjs-used-atoms-04: the config files that are there are declared, whatever their extension, with the hand-off %s',
    async (_shape, run, isWebpack) => {
      const project = appProject({
        'next.config.mjs': 'export default {}\n',
        'postcss.config.js': 'export default { plugins: {} }\n',
      })
      rmSync(path.join(project.dir, 'next.config.ts'))
      rmSync(path.join(project.dir, 'postcss.config.mjs'))
      const { messages } = await runAtomic(project, [], run)
      const named = dependencyFiles(messages)
      const found = [
        path.join(project.dir, 'next.config.mjs'),
        path.join(project.dir, 'postcss.config.js'),
      ]
      // Turbopack is given both by name; webpack has them named or held by a directory, never both.
      expect(declaredFiles(messages, found, isWebpack)).toEqual(
        found.toSorted((a, b) => a.localeCompare(b)),
      )
      expect(found.filter((file) => named.includes(file))).toEqual(isWebpack ? [] : found)
      expect(named).not.toContain(path.join(project.dir, 'next.config.ts'))
      expect(named).not.toContain(path.join(project.dir, 'postcss.config.mjs'))
    },
  )

  it('AC-nextjs-used-atoms-04: with the hand-off webpack’s callback leaves, no file is declared both by name and by a directory that holds it', async () => {
    const project = appProject()
    const { messages } = await runAtomic(project, [], { isBundlerDir: true })
    const recorded = Object.keys(recordOf(project).files)
      .map((key) => path.join(project.dir, key))
      .filter((file) => isInside(project.dir, file))
    const configs = [
      path.join(project.dir, 'postcss.config.mjs'),
      path.join(project.dir, 'next.config.ts'),
    ]
    const toDeclare = [...new Set([...recorded, ...configs])]
    const links = absoluteLinks(project.dir, recordOf(project).links)
    // Every file is still declared, by name or by a directory that holds it.
    expect(declaredFiles(messages, toDeclare, true, links)).toEqual(
      toDeclare.toSorted((a, b) => a.localeCompare(b)),
    )
    expect(declaredTwice(messages, toDeclare, links)).toEqual([])
    // The `dependency` messages name exactly the files no declared directory holds.
    const unheld = toDeclare.filter((file) => !isHeld(messages, file, links))
    expect(dependencyFiles(messages)).toEqual(unheld.toSorted((a, b) => a.localeCompare(b)))
  })

  it('AC-nextjs-used-atoms-04: a dependency installed the pnpm way is declared on webpack through the link webpack follows, and not also by name', async () => {
    const store = 'node_modules/.pnpm/ok-lib@1.0.0/node_modules/ok-lib'
    const project = makeProject({
      'app/page.tsx':
        "import { gapped } from 'ok-lib'\n\nexport default function Page() {\n  return <div className={gapped} />\n}\n",
      ...Object.fromEntries(
        Object.entries(OK_LIB).map(([file, text]) => [`${store}/${file}`, text]),
      ),
    })
    symlinkSync(path.join(project.dir, store), path.join(project.dir, 'node_modules/ok-lib'), 'dir')
    const stored = [
      path.join(project.dir, store, 'index.js'),
      path.join(project.dir, store, 'package.json'),
    ]

    const webpack = await runAtomic(project, [], { isBundlerDir: true })
    // Control: the file was read.
    expect(Object.keys(recordOf(project).files)).toContain(`${store}/index.js`)
    expect(dependencyFiles(webpack.messages).filter((file) => stored.includes(file))).toEqual([])

    const turbopack = await runAtomic(project)
    expect(dependencyFiles(turbopack.messages).filter((file) => stored.includes(file))).toEqual(
      stored.toSorted((a, b) => a.localeCompare(b)),
    )
  })

  it('AC-nextjs-used-atoms-04: with the hand-off Turbopack leaves, a file a declared directory holds is still named too', async () => {
    const project = appProject()
    const { messages } = await runAtomic(project)
    const page = path.join(project.dir, 'app/page.tsx')
    expect(declaredTwice(messages, [page])).toEqual([page])
  })

  it.each([
    ['as Turbopack leaves it', {}, false],
    [
      'as webpack’s callback leaves it, with another project’s next.config in the working directory',
      { isBundlerDir: true },
      true,
    ],
  ])(
    'AC-nextjs-used-atoms-04: a file read outside the root is named in no message, with the hand-off %s',
    async (_shape, run, isInOtherProject) => {
      const outside = makeProject({
        'shared.ts': "import { cx } from '@navecss/core/cx'\n\nexport const hide = cx('hidden')\n",
      })
      const project = makeProject({
        'app/page.tsx':
          "import { hide } from '@outside/shared'\n\nexport default function Page() {\n  return <div className={hide} />\n}\n",
      })
      const reach = path.relative(project.dir, outside.dir).split(path.sep).join('/')
      project.write({
        'tsconfig.json': JSON.stringify({
          compilerOptions: {
            jsx: 'preserve',
            baseUrl: '.',
            paths: { '@/*': ['./*'], '@outside/*': [`${reach}/*`] },
          },
        }),
      })
      const startedIn = process.cwd()
      if (isInOtherProject) process.chdir(makeProject().dir)
      let result: Awaited<ReturnType<typeof runAtomic>>
      try {
        result = await runAtomic(project, [], run)
      } finally {
        process.chdir(startedIn)
      }
      // Control: the file outside the root was read, so its atom is in the layer.
      expect(atomsIn(result.css)).toContain('hidden')
      expect(Object.keys(recordOf(project).files).some((file) => file.endsWith('shared.ts'))).toBe(
        true,
      )
      const named = result.messages.flatMap((message) =>
        [message.file, message.dir].filter((value): value is string => typeof value === 'string'),
      )
      expect(named.length).toBeGreaterThan(0)
      for (const entry of named) {
        expect(entry === project.dir || isInside(project.dir, entry)).toBe(true)
        expect(entry === outside.dir || isInside(outside.dir, entry)).toBe(false)
      }
    },
  )
})

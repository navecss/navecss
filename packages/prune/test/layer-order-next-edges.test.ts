/**
 * The layer order check on synthetic `.next` directories where what Next.js writes is unusual: a
 * manifest read as data and never run, a listed path that is not a file, a parallel-route slot
 * that names a route twice, and a project whose own path below Turbopack's root spells the app
 * directory's name.
 */
import { chmodSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Printed } from './helpers/hook-run.ts'
import type { KeyShape, RouteSpec } from './helpers/layer-order-next.ts'
import type { Project } from './helpers/project.ts'

import {
  CONSUMER_FILE,
  goodRoute,
  LAYERS_FILE,
  nextBuild,
  OVERRIDES_FILE,
  PLAIN_FILE,
  routeListing,
  runOrderCheck,
  SHAPES,
  writeBuildFile,
} from './helpers/layer-order-next.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()
registerParity()

const ONE_PROBLEM = 'Nave stopped the build: 1 problem, listed above.'
const BUILD_LEVEL = /the layer order could not be read for Next\.js 16\.2\.0/u
const NOT_CHECKED = /the layer order was not checked on/u
const PACKAGE = path.resolve(import.meta.dirname, '..')

/**
 * The manifest file of a route, relative to the build directory.
 */
function manifestOf(project: Project, dir: string): string {
  return path.join(project.dir, '.next/server/app', dir, 'page_client-reference-manifest.js')
}

/**
 * Every file under `directory` with one of the extensions, as absolute paths.
 */
function filesUnder(directory: string, extensions: readonly string[]): string[] {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && extensions.some((end) => entry.name.endsWith(end)))
    .map((entry) => path.join(entry.parentPath, entry.name))
}

/**
 * Rewrites the item `{"path": item}` of a manifest file as the bare string `item`, and fails when
 * the file holds no such item.
 */
function asStringItem(file: string, item: string): void {
  const text = readFileSync(file, 'utf8')
  const written = JSON.stringify(item).slice(1, -1)
  const changed = text.replace(`{"path":"${written}","inlined":false}`, () => `"${written}"`)
  if (changed === text) throw new Error(`${file} lists no item with the path "${item}"`)
  writeFileSync(file, changed)
}

const RUNS_CODE = /\bnode:vm\b|\bnew Function\b|\beval\s*\(|\bvm\.run/u

/**
 * The manifest as Turbopack writes it from 16.5.1: a prefix constant, an array of names made
 * with `+`, arrays of items that name them by index, a helper that the module maps call, and
 * `??=` on the registry.
 */
function newestForm(project: Project, files: readonly string[]): string {
  const name = path.basename(project.dir)
  const items = files.map((_, index) => `{"path":s[${index}],"inlined":false}`).join(',')
  const names = files.map((file) => `p0+${JSON.stringify(path.basename(file))}`).join(',')
  return [
    '(() => {',
    'const p0 = "static/chunks/";',
    `const s = [${names}];`,
    `const l = [[s[0]],[],[${items}]];`,
    'const e = (id, chunks, async = false) => ({ id, name: "*", chunks, async });',
    `const m = {"moduleLoading":{"prefix":""},"clientModules":{"[project]/node_modules/next/x.js":e(28926,l[0])},"entryCSSFiles":{"[project]/${name}/app/shop/page":l[2]},"entryJSFiles":{}};`,
    '(globalThis.__RSC_MANIFEST ??= {})["/shop/page"] = m;',
    '})();',
    '',
  ].join('\n')
}

describe('AC-layer-order-guard-28: the check runs no code from a manifest', () => {
  it('finds a script that runs code in what it scans (control: the scan is not blind)', () => {
    expect(RUNS_CODE.test("import vm from 'node:vm'")).toBe(true)
    expect(RUNS_CODE.test('const run = new Function("return 1")')).toBe(true)
    expect(RUNS_CODE.test('eval(code)')).toBe(true)
    expect(RUNS_CODE.test('const reader = parseSync(file, code)')).toBe(false)
  })

  it('holds no node:vm, new Function or eval( in the source', () => {
    const files = filesUnder(path.join(PACKAGE, 'src'), ['.ts'])

    expect(files.length).toBeGreaterThan(10)
    const running = files.filter((file) => RUNS_CODE.test(readFileSync(file, 'utf8')))
    expect(running.map((file) => path.relative(PACKAGE, file))).toEqual([])
  })

  it('holds no node:vm, new Function or eval( in the built dist', () => {
    const files = filesUnder(path.join(PACKAGE, 'dist'), ['.js'])

    expect(files.length, 'this package is built').toBeGreaterThan(10)
    const running = files.filter((file) => RUNS_CODE.test(readFileSync(file, 'utf8')))
    expect(running.map((file) => path.relative(PACKAGE, file))).toEqual([])
  })

  describe.each(SHAPES)('%s keys', (shape) => {
    it('a manifest whose value is code is not read, and its route is not judged', async () => {
      const spec = { shape, routes: [routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE])] }
      const project = await nextBuild(spec)
      const file = manifestOf(project, 'shop')
      const text = readFileSync(file, 'utf8')
      const code = text
        .replace('"/shop/page"] = ', () => '"/shop/page"] = Object.assign({}, ')
        .replace(/\}(\n\}\)\(\)\n|\n)$/u, (end) => `})${end.slice(1)}`)
      expect(code, 'the manifest value is now a call').toContain('Object.assign({}, {')
      writeFileSync(file, code)
      const printed = await runOrderCheck(project)

      expect(printed.error).toBeUndefined()
      expect(printed.errors).toEqual([])
      expect(printed.warnings).toHaveLength(2)
      expect(printed.warnings[0]).toContain('server/app/shop/page_client-reference-manifest.js')
      expect(printed.warnings[1]).toMatch(BUILD_LEVEL)
      expect(printed.warnings[1]).not.toContain('/shop')
    })

    it('control: the same manifest with the value as a literal is read, and the inverted route stops the build', async () => {
      const spec = { shape, routes: [routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE])] }
      const printed = await runOrderCheck(await nextBuild(spec))

      expect(printed.error?.message).toBe(ONE_PROBLEM)
      expect(printed.errors[0]).toContain('route /shop ')
    })
  })

  describe('Turbopack from Next.js 16.5.1 writes the constants it names', () => {
    it('reads the chain through the constants, so an inverted route stops the build', async () => {
      const project = await nextBuild({ shape: 'turbopack', routes: [goodRoute('ok')] })
      const files = [OVERRIDES_FILE, LAYERS_FILE]
      project.write({
        '.next/server/app/shop/page_client-reference-manifest.js': newestForm(project, files),
      })
      const printed = await runOrderCheck(project)

      expect(printed.error?.message).toBe(ONE_PROBLEM)
      expect(printed.errors[0]).toContain('route /shop ')
      expect(printed.errors[0]).toContain(`@layer overrides is registered in ${OVERRIDES_FILE}`)
    })

    it('reads the same constants as a whole good route that passes silently', async () => {
      const project = await nextBuild({ shape: 'turbopack', routes: [goodRoute('ok')] })
      const files = [LAYERS_FILE, PLAIN_FILE]
      project.write({
        '.next/server/app/shop/page_client-reference-manifest.js': newestForm(project, files),
      })

      expect(await runOrderCheck(project)).toEqual({ error: undefined, errors: [], warnings: [] })
    })
  })
})

describe('AC-layer-order-guard-15: a listed path that is not a file is an unreadable entry', () => {
  describe.each(SHAPES)('%s keys', (shape) => {
    it.each([
      ['an empty path', '', 'object'],
      ['a dot', '.', 'object'],
      ['a directory', 'static/css', 'object'],
      ['an empty string', '', 'string'],
      ['a dot as a string', '.', 'string'],
      ['a directory as a string', 'static/css', 'string'],
      ['a NUL byte', 'static/a\u{0}b.css', 'object'],
      ['a name over 255 bytes', `static/${'x'.repeat(300)}.css`, 'object'],
      ['a NUL byte as a string', 'static/a\u{0}b.css', 'string'],
      ['a name over 255 bytes as a string', `static/${'x'.repeat(300)}.css`, 'string'],
    ])(
      'AC-layer-order-guard-15: %s ahead of a real stylesheet warns once and neither throws nor stops the build (%s)',
      async (_name, item, form) => {
        const spec = { shape, routes: [routeListing('shop', [item, LAYERS_FILE])] }
        const project = await nextBuild(spec)
        if (form === 'string') asStringItem(manifestOf(project, 'shop'), item)
        const printed = await runOrderCheck(project)

        expect(printed.error).toBeUndefined()
        expect(printed.errors).toEqual([])
        expect(printed.warnings).toHaveLength(1)
        expect(printed.warnings[0]).toMatch(NOT_CHECKED)
        expect(printed.warnings[0]).toContain(`1 App Router route: /shop (${item})`)
        expect(printed.warnings[0]).toContain('not in .next')
        expect(printed.warnings[0]).not.toContain('could not be read for Next.js')
      },
    )
  })
})

describe.skipIf(process.getuid?.() === 0)(
  'AC-layer-order-guard-15: a listed path the process may not open is an unreadable entry',
  () => {
    describe.each(SHAPES)('%s keys', (shape) => {
      it('AC-layer-order-guard-15: a stylesheet in a directory it may not search ahead of a real one warns once and neither throws nor stops the build', async () => {
        const item = 'locked/a.css'
        const spec = { shape, routes: [routeListing('shop', [item, LAYERS_FILE])] }
        const project = await nextBuild(spec)
        writeBuildFile(project, item, '.a {\n  color: red;\n}\n')
        const locked = path.join(project.dir, '.next/locked')
        chmodSync(locked, 0o000)
        try {
          const printed = await runOrderCheck(project)

          expect(printed.error).toBeUndefined()
          expect(printed.errors).toEqual([])
          expect(printed.warnings).toHaveLength(1)
          expect(printed.warnings[0]).toMatch(NOT_CHECKED)
          expect(printed.warnings[0]).toContain(`1 App Router route: /shop (${item})`)
          expect(printed.warnings[0]).toContain('not in .next')
        } finally {
          chmodSync(locked, 0o755)
        }
      })
    })
  },
)

describe('AC-layer-order-guard-14: a route is listed once under its reason', () => {
  describe.each(SHAPES)('%s keys', (shape) => {
    it('a parallel-route slot that shares its page’s route is counted once', async () => {
      const some = [OVERRIDES_FILE, CONSUMER_FILE]
      const routes: RouteSpec[] = [
        goodRoute('ok'),
        routeListing('', some),
        routeListing('@modal', some),
      ]
      const printed = await runOrderCheck(await nextBuild({ shape, routes }))

      expect(printed.error).toBeUndefined()
      expect(printed.warnings).toHaveLength(1)
      expect(printed.warnings[0]).toContain('on 1 App Router route: /.')
    })
  })
})

describe('AC-layer-order-guard-14: one inverted route is one stop', () => {
  describe.each(SHAPES)('%s keys', (shape) => {
    it('a parallel-route slot of an inverted route does not stop the build a second time', async () => {
      const inverted = [OVERRIDES_FILE, LAYERS_FILE]
      const routes: RouteSpec[] = [routeListing('', inverted), routeListing('@modal', inverted)]
      const printed = await runOrderCheck(await nextBuild({ shape, routes }))

      expect(printed.error?.message).toBe(ONE_PROBLEM)
      expect(printed.errors).toHaveLength(1)
      expect(printed.errors[0]).toContain('route / ')
    })

    it('control: two different inverted routes are two stops', async () => {
      const inverted = [OVERRIDES_FILE, LAYERS_FILE]
      const routes: RouteSpec[] = [routeListing('one', inverted), routeListing('two', inverted)]
      const printed = await runOrderCheck(await nextBuild({ shape, routes }))

      expect(printed.error?.message).toBe('Nave stopped the build: 2 problems, listed above.')
      expect(printed.errors).toHaveLength(2)
    })
  })
})

describe('AC-layer-order-guard-15: a project below Turbopack root whose path spells the app directory', () => {
  const shape: KeyShape = 'turbopack'

  it.each(['apps/web', 'app/web', 'app'])(
    'a project at %s below the root stops an inverted route and prints nothing else',
    async (directory) => {
      const routes = [routeListing('', [OVERRIDES_FILE, LAYERS_FILE])]
      const printed: Printed = await runOrderCheck(await nextBuild({ shape, routes, directory }))

      expect(printed.error?.message).toBe(ONE_PROBLEM)
      expect(printed.errors).toHaveLength(1)
      expect(printed.errors[0]).toContain('route / ')
      expect(printed.warnings).toEqual([])
    },
  )
})

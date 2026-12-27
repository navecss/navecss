/* eslint-disable unicorn/consistent-function-scoping, unicorn/max-nested-calls, unicorn/no-null, unicorn/prefer-iterator-to-array -- table-driven and mutant checks that read better whole */
/**
 * The option `uncheckedLayerOrder` on `withNave()`: its name and two values as the published
 * declaration files carry them, its refusal of every other value from the call itself with the
 * message core's check gives, and what `withNave()` hands the PostCSS plugin and the build check
 * (never the option, so changing it on a warm cache never reads as changed options).
 */
import { assertOptions } from '@navecss/core/collect'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  createProgram,
  flattenDiagnosticMessageText,
  getPreEmitDiagnostics,
  ModuleKind,
  ModuleResolutionKind,
  ScriptTarget,
} from 'typescript'
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'

import { digestOf } from '../src/digest.ts'
import { HANDOFF_VARIABLE } from '../src/handoff.ts'
import { withNave } from '../src/index.ts'
import { goodRoute } from './helpers/layer-order-next.ts'
import { compareValues, registerParity } from './helpers/layer-order-parity.ts'
import { builtOf } from './helpers/layer-order-strict-synth-builds.ts'
import { EMPTY, recording } from './helpers/layer-order-strict-synth.ts'
import { pageCalling, registerIsolation } from './helpers/plugin-fixtures.ts'
import { DEFINE_KEY, handoffInEnv, PHASE, settle } from './helpers/wrapper-config.ts'

registerIsolation()
registerParity()

const DIST = path.resolve(import.meta.dirname, '../dist')
const REFUSAL = "uncheckedLayerOrder must be 'warn' or 'error'."

/**
 * The shapes of the option the tests run under: the call with no second argument, a key that is
 * absent, a key set to `undefined`, the default written out and the opt-in.
 */
const SHAPES: readonly (readonly [string, Record<string, unknown> | undefined])[] = [
  ['absent', undefined],
  ['absent key', { keep: ['flex'] }],
  ['undefined key', { keep: ['flex'], uncheckedLayerOrder: undefined }],
  ['written default', { keep: ['flex'], uncheckedLayerOrder: 'warn' }],
  ['opt-in', { keep: ['flex'], uncheckedLayerOrder: 'error' }],
]

/**
 * `withNave()` called with `options`, which the typed signature would not take in every case.
 */
function wrap(config: object, options: unknown): unknown {
  return (withNave as (config: object, options?: unknown) => unknown)(config, options)
}

describe('AC-layer-order-strict-01: withNave() takes the option under each shape, as an object and as a function', () => {
  let saved: string | undefined

  beforeEach(() => {
    saved = process.env[HANDOFF_VARIABLE]
  })

  afterEach(() => {
    if (saved === undefined) delete process.env[HANDOFF_VARIABLE]
    else process.env[HANDOFF_VARIABLE] = saved
  })

  it.each(SHAPES)(
    'AC-layer-order-strict-01: an object config under %s returns and prints nothing',
    async (_name, options) => {
      const recorded = await recording(() => {
        wrap({}, options)
      })

      expect(recorded).toEqual(EMPTY)
    },
  )

  it.each(SHAPES)(
    'AC-layer-order-strict-01: a function config under %s returns, and the config it makes is built without printing',
    async (_name, options) => {
      const recorded = await recording(async () => {
        await settle(wrap(() => ({}), options))
      })

      expect(recorded).toEqual(EMPTY)
    },
  )
})

describe('AC-layer-order-strict-01: the name and the two values are the ones the published declarations carry', () => {
  const OPTIONS_TYPES = readFileSync(path.join(DIST, 'options.d.ts'), 'utf8')

  it('AC-layer-order-strict-01: the declaration of NaveOptions names uncheckedLayerOrder with exactly the values error and warn', () => {
    const declared = /uncheckedLayerOrder\?: ([^;\n]+);/u.exec(OPTIONS_TYPES)?.[1]

    expect(declared).toBe("'error' | 'warn'")
    expect(OPTIONS_TYPES.match(/uncheckedLayerOrder/gu)).toHaveLength(1)
  })

  it('AC-layer-order-strict-01: the option is optional and is the only key of its name in the package entry’s declarations', () => {
    const entry = readFileSync(path.join(DIST, 'index.d.ts'), 'utf8')

    expect(entry).toContain('NaveOptions')
    expect(OPTIONS_TYPES).toMatch(/export interface NaveOptions/u)
  })
})

const IMPORT = `import { withNave } from ${JSON.stringify(path.join(DIST, 'index.js'))}\n`

/**
 * The consumer files the type rows check, by name, compiled together against the declaration files
 * in `dist/`.
 */
const SNIPPETS = {
  accepted: `${IMPORT}withNave({}, { uncheckedLayerOrder: 'warn' })\nwithNave({}, { uncheckedLayerOrder: 'error' })\nwithNave(() => ({}), { uncheckedLayerOrder: 'error' })\n`,
  refused: `${IMPORT}
// @ts-expect-error a boolean is not a value
withNave({}, { uncheckedLayerOrder: true })
// @ts-expect-error a boolean is not a value
withNave({}, { uncheckedLayerOrder: false })
// @ts-expect-error another string is not a value
withNave({}, { uncheckedLayerOrder: 'strict' })
// @ts-expect-error the value is case sensitive
withNave({}, { uncheckedLayerOrder: 'Error' })
// @ts-expect-error the empty string is not a value
withNave({}, { uncheckedLayerOrder: '' })
`,
  control: `${IMPORT}withNave({}, { uncheckedLayerOrder: true })\n`,
} as const

type SnippetName = keyof typeof SNIPPETS

const scratch = mkdtempSync(path.join(tmpdir(), 'prune-order-types-'))
let checked: Map<SnippetName, string[]> | undefined

/**
 * The diagnostics of every snippet from one program on the installed TypeScript, in strict mode.
 */
function checkSnippets(): Map<SnippetName, string[]> {
  const names = Object.keys(SNIPPETS) as SnippetName[]
  const files = new Map(names.map((name) => [name, path.join(scratch, `${name}.mts`)]))
  for (const [name, file] of files) writeFileSync(file, SNIPPETS[name])
  const program = createProgram([...files.values()], {
    lib: ['lib.esnext.d.ts'],
    module: ModuleKind.NodeNext,
    moduleResolution: ModuleResolutionKind.NodeNext,
    noEmit: true,
    skipLibCheck: true,
    strict: true,
    target: ScriptTarget.ESNext,
    types: [],
  })
  return new Map(
    [...files].map(([name, file]) => [
      name,
      getPreEmitDiagnostics(program, program.getSourceFile(file)).map(
        (item) => `TS${item.code}: ${flattenDiagnosticMessageText(item.messageText, '\n')}`,
      ),
    ]),
  )
}

function diagnosticsFor(name: SnippetName): string[] {
  // eslint-disable-next-line unicorn/no-top-level-assignment-in-function -- a lazy memo: the first call checks every snippet
  checked ??= checkSnippets()
  return checked.get(name) ?? []
}

afterAll(() => {
  rmSync(scratch, { force: true, recursive: true })
})

describe('AC-layer-order-strict-01: a TypeScript fixture compiled against the published declarations', () => {
  it('AC-layer-order-strict-01: warn and error compile, as an object config and as a function config', () => {
    expect(diagnosticsFor('accepted')).toEqual([])
  })

  it('AC-layer-order-strict-01: true, false and other string literals are each a type error', () => {
    // Each line carries `// @ts-expect-error`: an unused one is itself an error, so an empty list
    // means every line failed to compile.
    expect(diagnosticsFor('refused')).toEqual([])
  })

  it('AC-layer-order-strict-01: control, the same call with no expectation is reported, naming the two values', () => {
    expect(diagnosticsFor('control').join('\n')).toContain('"error" | "warn"')
  })
})

/**
 * Every value the refusal covers, with the way the test names it.
 */
const REFUSED: readonly (readonly [string, unknown])[] = [
  ['true', true],
  ['false', false],
  ['null', null],
  ['0', 0],
  ['1', 1],
  ['the empty string', ''],
  ['error with a trailing space', 'error '],
  ['Error', 'Error'],
  ['WARN', 'WARN'],
  ['warning', 'warning'],
  ['ignore', 'ignore'],
  ['strict', 'strict'],
  ['an object', {}],
  ['an array', ['error']],
  ['a String object', new String('error')], // eslint-disable-line unicorn/new-for-builtins -- a value the refusal must cover
]

/**
 * The message of the error `task` throws, or `undefined` when it does not throw.
 */
function thrownBy(task: () => unknown): string | undefined {
  try {
    task()
  } catch (error) {
    return (error as Error).message
  }
}

describe('AC-layer-order-strict-02: any other value is refused from the call itself, by one check', () => {
  it.each(REFUSED)(
    'AC-layer-order-strict-02: %s is refused with the exact message, from withNave() with an object config',
    (_name, value) => {
      expect(thrownBy(() => wrap({}, { uncheckedLayerOrder: value }))).toBe(
        `withNave(): ${REFUSAL}`,
      )
    },
  )

  it.each(REFUSED)(
    'AC-layer-order-strict-02: %s is refused from withNave() itself with a function config, never later when Next.js calls the function',
    (_name, value) => {
      let calls = 0
      const config = (): object => {
        calls += 1
        return {}
      }

      expect(thrownBy(() => wrap(config, { uncheckedLayerOrder: value }))).toBe(
        `withNave(): ${REFUSAL}`,
      )
      expect(calls).toBe(0)
    },
  )

  it.each(REFUSED)(
    'AC-layer-order-strict-02: for %s the message is the one core’s assertOptions gives, with its prefix swapped and nothing else changed',
    (_name, value) => {
      const core = thrownBy(() => assertOptions({ uncheckedLayerOrder: value } as never, undefined))
      const prune = thrownBy(() => wrap({}, { uncheckedLayerOrder: value }))

      expect(core).toBe(`navePlugin(): ${REFUSAL}`)
      expect(prune).toBe(core?.replace(/^navePlugin\(\): /u, 'withNave(): '))
    },
  )

  it('AC-layer-order-strict-02: control, the two values and the absent key are not refused', () => {
    for (const value of ['warn', 'error', undefined]) {
      expect(thrownBy(() => wrap({}, { uncheckedLayerOrder: value }))).toBeUndefined()
    }
  })
})

describe('AC-layer-order-strict-26: options that do not carry the option as their own key reach the wrapper’s consumers untouched', () => {
  let saved: string | undefined

  beforeEach(() => {
    saved = process.env[HANDOFF_VARIABLE]
  })

  afterEach(() => {
    if (saved === undefined) delete process.env[HANDOFF_VARIABLE]
    else process.env[HANDOFF_VARIABLE] = saved
  })

  class Options {
    get keep(): string[] {
      return ['flex']
    }
  }
  const SHAPED: readonly (readonly [string, object])[] = [
    ['a plain object', { keep: ['flex'] }],
    ['an object that inherits keep', Object.create({ keep: ['flex'] }) as object],
    ['a class instance with a keep getter', new Options()],
  ]

  it.each(SHAPED)(
    'AC-layer-order-strict-26: %s gives the define the map holding flex',
    (_name, options) => {
      const config = wrap({}, options) as { compiler?: { define?: Record<string, string> } }
      const map = JSON.parse(config.compiler?.define?.[DEFINE_KEY] ?? '{}') as object

      expect(Object.keys(map)).toEqual(['flex'])
    },
  )
})

describe('AC-layer-order-strict-26: the option never reaches the PostCSS plugin or the options the build check compares', () => {
  let saved: string | undefined

  beforeEach(() => {
    saved = process.env[HANDOFF_VARIABLE]
  })

  afterEach(() => {
    if (saved === undefined) delete process.env[HANDOFF_VARIABLE]
    else process.env[HANDOFF_VARIABLE] = saved
  })

  const KEPT = SHAPES.filter(([, options]) => options !== undefined)

  /**
   * The options `withNave()` handed the plugin for the shape, as the plugin reads them.
   */
  async function handedFor(options: Record<string, unknown> | undefined): Promise<object> {
    await settle(wrap({}, options))
    return handoffInEnv().options
  }

  it.each(SHAPES)(
    'AC-layer-order-strict-26: the hand-off under %s holds no uncheckedLayerOrder key',
    async (_name, options) => {
      const handed = await handedFor(options)

      expect(Object.keys(handed)).not.toContain('uncheckedLayerOrder')
      expect(JSON.stringify(handed)).not.toContain('uncheckedLayerOrder')
    },
  )

  it('AC-layer-order-strict-26: the hand-off of a function config, in each mode, holds no such key either', async () => {
    for (const phase of ['phase-development-server', 'phase-production-build']) {
      const wrapped = wrap(() => ({}), { keep: ['flex'], uncheckedLayerOrder: 'error' }) as (
        phase: string,
        context: unknown,
      ) => unknown
      await wrapped(phase, {})

      expect(Object.keys(handoffInEnv().options)).not.toContain('uncheckedLayerOrder')
    }
  })

  it('AC-layer-order-strict-26: the four options digests are equal, and so are the options with the key set to its default', async () => {
    const digests = []
    for (const [, options] of KEPT) {
      digests.push(digestOf(JSON.stringify(await handedFor(options))))
    }

    expect(new Set(digests).size).toBe(1)
  })

  it.each(KEPT)(
    'AC-layer-order-strict-26: the build check the wrapper installs compares the options of the plugin’s record equal under %s',
    async (_name, options) => {
      const project = await builtOf({
        files: { 'app/page.tsx': pageCalling("'flex'") },
        options: { keep: ['flex'] },
        routes: [goodRoute('ok')],
        shape: 'turbopack',
      })
      const resolved = (await settle(wrap({}, options))) as unknown as {
        compiler: { runAfterProductionCompile: (metadata: object) => Promise<void> }
      }
      const recorded = await recording(() =>
        resolved.compiler.runAfterProductionCompile({
          projectDir: project.dir,
          distDir: path.join(project.dir, '.next'),
        }),
      )

      expect(recorded).toEqual(EMPTY)
      await compareValues({ options: { keep: ['flex'] }, project })
    },
  )

  it('AC-layer-order-strict-26: control, other options that differ from the plugin’s record stop the build as changed options', async () => {
    const project = await builtOf({
      files: { 'app/page.tsx': pageCalling("'flex'") },
      options: { keep: ['flex'] },
      routes: [goodRoute('ok')],
      shape: 'turbopack',
    })
    const resolved = (await settle(wrap({}, { keep: ['flex', 'block'] }))) as unknown as {
      compiler: { runAfterProductionCompile: (metadata: object) => Promise<void> }
    }
    const recorded = await recording(() =>
      resolved.compiler.runAfterProductionCompile({
        projectDir: project.dir,
        distDir: path.join(project.dir, '.next'),
      }),
    )

    expect(recorded.outcome.kind).toBe('threw')
    expect(recorded.calls[0]?.text).toContain('options')
  })

  it('AC-layer-order-strict-26: the mode of a function config is kept in the hand-off whatever the option says', async () => {
    await settle(wrap(() => ({}), { keep: ['flex'], uncheckedLayerOrder: 'error' }))

    expect(handoffInEnv().phase).toBe(PHASE)
  })
})

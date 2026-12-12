/**
 * AC-vite-css-target-29 and AC-vite-css-target-30, edges the rows leave: a target written as a
 * string, in capitals, as `es5` or `es6`, Lightning CSS targets of `{}`, and an environment with a
 * name of its own.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { ScratchApp } from './helpers/vite-app.ts'

import { isCssTargetBelow, isLightningTargetsBelow } from '../src/vite-floor-below.ts'
import { navePlugin } from '../src/vite.ts'
import { makeApp } from './helpers/vite-app.ts'
import { expectedWarning, recordingLogger, WARNING_OPENING } from './helpers/vite-floor-warning.ts'
import { bareConfig, FLOOR, FLOOR_APIS, TOKENS_APP } from './helpers/vite-floor.ts'

describe('AC-vite-css-target-29: the comparison reads each way a target is written', () => {
  it.each([
    ['chrome124', true],
    ['Chrome124', true],
    ['chrome125', false],
    ['es5', true],
    ['es6', true],
    ['es2015', true],
    ['es2025', false],
    ['esnext', false],
    ['ie11', true],
    ['safari17.6', true],
    ['safari18.0', false],
    ['node18', false],
  ])('a string target %s is below the floor: %s', (target, expected) => {
    expect(isCssTargetBelow(target)).toBe(expected)
    expect(isCssTargetBelow([target])).toBe(expected)
  })

  it('AC-vite-css-target-29: false, an empty list and an empty targets object are not below', () => {
    expect(isCssTargetBelow(false)).toBe(false)
    expect(isCssTargetBelow([])).toBe(false)
    expect(isLightningTargetsBelow({})).toBe(false)
  })
})

describe.each(Object.entries(FLOOR_APIS))(
  'AC-vite-css-target-30 on Vite %s: an environment with a name of its own',
  (_name, api) => {
    let app: ScratchApp
    beforeAll(() => {
      app = makeApp(TOKENS_APP)
    })
    afterAll(() => {
      app.dispose()
    })

    it('names environments.<name>.build.target for a custom environment stating a JavaScript target', async () => {
      const { logger, warnings } = recordingLogger()
      await api.resolveConfig(
        bareConfig(app.root, 'postcss', [navePlugin()], {
          environments: { client: {}, worker: { build: { target: 'es2022' } } },
          customLogger: logger,
          logLevel: 'warn',
        }),
        'build',
      )

      expect(warnings.filter((each) => each.startsWith(WARNING_OPENING))).toEqual([
        expectedWarning(['environments.worker.build.target']),
      ])
    })

    it('the unstated environment beside it still resolves to the floor', async () => {
      const resolved = await api.resolveConfig(
        bareConfig(app.root, 'postcss', [navePlugin()], {
          environments: { client: {}, worker: { build: { target: 'es2022' } } },
        }),
        'build',
      )

      expect(resolved.environments.client!.build.cssTarget).toEqual(FLOOR)
    })
  },
)

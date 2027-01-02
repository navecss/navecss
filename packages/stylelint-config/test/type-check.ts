/**
 * AC-consumer-constraints-25 covers: R16 (the `Config` type-compile clause), and
 * AC-consumer-constraints-48 covers: R26 (the same clause for `./color`).
 *
 * Not a vitest test: compiled by `tsc --noEmit` (this package's own `typecheck` script and
 * `test/package-shape.test.ts`'s dedicated `tsc` invocation), never executed. Its only job is
 * to fail the BUILD if the default export of either config entry ever stops being assignable to
 * stylelint's own `Config` type, using the hand-written `index.d.ts` and `color.d.ts`. The color
 * config is imported by package name, so its `exports` entry is what TypeScript resolves.
 */
import type { Config } from 'stylelint'

import color from '@navecss/stylelint-config/color'

import config from '../index.js'

const typed: Config = config
void typed

const typedColor: Config = color
void typedColor

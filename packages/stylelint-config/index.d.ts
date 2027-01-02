import type { Config } from 'stylelint'

/**
 * The `outline: none` / `outline: 0` pattern the default export's `outline` check uses,
 * exported so a consuming module can read it rather than copy it.
 */
export declare const OUTLINE_GUARD_PATTERN: string[]

/**
 * The consumer-facing message the default export's `outline` check prints, exported so a
 * consuming module can assert against it rather than duplicate it.
 */
export declare const OUTLINE_GUARD_CONSUMER_MESSAGE: string

/**
 * The consumer-facing message the default export's `outline-style` check prints, exported so a
 * consuming module can assert against it rather than duplicate it.
 */
export declare const OUTLINE_STYLE_GUARD_CONSUMER_MESSAGE: string

/**
 * The rule id the "declared custom properties" check registers itself under:
 * `@navecss/declared-custom-properties`. Re-exported from `./declared-custom-properties.js` so
 * a consuming module can read it rather than retype it.
 */
export declare const declaredCustomPropertiesRuleName: string

declare const config: Config
export default config

/**
 * The config `@navecss/stylelint-config/color` exports: the color part of the check that values
 * use a `var()` or an admitted keyword, on its own.
 */
export declare const colorConfig: Config

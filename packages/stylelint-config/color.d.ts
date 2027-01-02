import type { Config } from 'stylelint'

/**
 * The color part of the check that values use a `var()` or an admitted keyword, on its own: a
 * whole stylelint config, so `extends` can name it.
 */
declare const color: Config
export default color

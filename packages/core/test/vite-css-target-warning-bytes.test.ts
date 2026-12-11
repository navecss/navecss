/**
 * AC-vite-css-target-26: the warning's text, pinned to the four renderings the documentation
 * gives, written out in full. The other warning tests compare with a template helper; this one
 * holds the bytes themselves, so a mistake the helper and the plugin share cannot pass.
 */
import { describe, expect, it } from 'vitest'

import { floorWarning } from '../src/vite-floor-message.ts'
import { expectedWarning } from './helpers/vite-floor-warning.ts'

const RENDERINGS: readonly { paths: string[]; text: string }[] = [
  {
    paths: ['build.cssTarget'],
    text: "navePlugin(): the CSS target in build.cssTarget is below Nave's browser floor (Chrome and Edge 125, Firefox 128, Safari 18). Nave's colours need the floor whatever the target, so a lower one does not make them work in older browsers, and it can cost you: the build can rewrite light-dark() in your CSS, Nave's colours included, into an emulation that a color-scheme set from script, or on part of the page, does not switch. Set build.cssTarget to the floor or above, in your Vite config and in any plugin that sets it. See \"Vite plugin setup\" in node_modules/@navecss/core/README.md.",
  },
  {
    paths: ['build.target'],
    text: "navePlugin(): the CSS target in build.target is below Nave's browser floor (Chrome and Edge 125, Firefox 128, Safari 18). Vite uses build.target for CSS as well when build.cssTarget is unset. Nave's colours need the floor whatever the target, so a lower one does not make them work in older browsers, and it can cost you: the build can rewrite light-dark() in your CSS, Nave's colours included, into an emulation that a color-scheme set from script, or on part of the page, does not switch. Set build.cssTarget to the floor or above, in your Vite config and in any plugin that sets it. Unlike build.target, build.cssTarget applies to CSS only, so your JavaScript target stays as it is. See \"Vite plugin setup\" in node_modules/@navecss/core/README.md.",
  },
  {
    paths: ['build.target', 'css.lightningcss.targets'],
    text: "navePlugin(): the CSS targets in build.target and css.lightningcss.targets are below Nave's browser floor (Chrome and Edge 125, Firefox 128, Safari 18). Vite uses build.target for CSS as well when build.cssTarget is unset. Nave's colours need the floor whatever the target, so a lower one does not make them work in older browsers, and it can cost you: the build can rewrite light-dark() in your CSS, Nave's colours included, into an emulation that a color-scheme set from script, or on part of the page, does not switch. Set build.cssTarget and css.lightningcss.targets to the floor or above, in your Vite config and in any plugin that sets them. Unlike build.target, build.cssTarget applies to CSS only, so your JavaScript target stays as it is. See \"Vite plugin setup\" in node_modules/@navecss/core/README.md.",
  },
  {
    paths: ['environments.ssr.build.cssTarget'],
    text: "navePlugin(): the CSS target in environments.ssr.build.cssTarget is below Nave's browser floor (Chrome and Edge 125, Firefox 128, Safari 18). Nave's colours need the floor whatever the target, so a lower one does not make them work in older browsers, and it can cost you: the build can rewrite light-dark() in your CSS, Nave's colours included, into an emulation that a color-scheme set from script, or on part of the page, does not switch. Set environments.ssr.build.cssTarget to the floor or above, in your Vite config and in any plugin that sets it. See \"Vite plugin setup\" in node_modules/@navecss/core/README.md.",
  },
]

describe('AC-vite-css-target-26 - the warning equals the documented renderings', () => {
  it.each(RENDERINGS)('the plugin renders $paths as documented', ({ paths, text }) => {
    expect(floorWarning(paths)).toBe(text)
  })

  it.each(RENDERINGS)('the tests’ template renders $paths as documented', ({ paths, text }) => {
    expect(expectedWarning(paths)).toBe(text)
  })
})

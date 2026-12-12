---
'@navecss/core': minor
---

`navePlugin()` from `@navecss/core/vite` now sets Vite's `build.cssTarget` to Nave's browser floor,
Chrome and Edge 125, Firefox 128 and Safari 18, when your config sets neither `build.cssTarget` nor
`build.target`. Under `css.transformer: 'lightningcss'` it also sets `css.lightningcss.targets` to
the floor when your config sets none, since `build.cssTarget` alone still rewrites `light-dark()`
under that transformer. A project that runs the plugin needs neither line in its config, and a line
already there keeps working.

Vite's own default targets older browsers, so for a project that set neither key the build now
writes all of its CSS for the floor, your own included:

- `light-dark()` is kept, in Nave's colours and in yours. The build used to rewrite every one into
  an emulation that a `color-scheme` set from script, or on part of the page, does not switch.
- CSS nesting is kept, where the build used to flatten it.
- `-webkit-backdrop-filter` and `-webkit-mask-image` are no longer added beside `backdrop-filter`
  and `mask-image`, and ones you wrote are removed, since the floor does not need them.
- Under `'lightningcss'`, Lightning CSS no longer lowers nesting before `@nave` is expanded, so the
  directive behaves as it does under the default transformer. In
  `.a { &:hover { color: red; } display: grid; @nave block; }`, `block` now wins where `grid` did.
  A rule written after a directive, such as `&:focus { outline: none }` after `focusRing`, now gets
  the order warning. And the error for a directive in a group rule nested in a style rule names the
  `& { @nave ...; }` workaround again.

A `build.cssTarget` or `build.target` you set yourself is used as you wrote it, and so is a
`css.lightningcss.targets` of your own. Vite uses `build.target` for CSS when `build.cssTarget` is
unset, so a project that sets only `build.target`, for its JavaScript, keeps the CSS that target
gives: `'es2020'` still rewrites `light-dark()` and flattens nesting. Set `build.cssTarget` beside
it, to the floor or above, to keep Nave's colours.

To keep the CSS your build wrote before, set `build: { target: 'baseline-widely-available' }`, which
is Vite's own default and changes nothing for your JavaScript. Under `'lightningcss'`, also set
`css.lightningcss.targets` to the targets Vite used by default:

```ts
// vite.config.ts
export default defineConfig({
  plugins: [navePlugin()],
  build: { target: 'baseline-widely-available' },
  css: {
    transformer: 'lightningcss',
    lightningcss: {
      targets: {
        chrome: 111 << 16,
        edge: 111 << 16,
        firefox: 114 << 16,
        safari: (16 << 16) | (4 << 8),
        ios_saf: (16 << 16) | (4 << 8),
      },
    },
  },
})
```

`vite build` now prints a warning when a CSS target is below the floor, these two included. The
plugin has no option to turn it off, since Nave's colours need the floor whatever the build targets.
Vite's `logLevel: 'error'` hides it, along with every other warning.

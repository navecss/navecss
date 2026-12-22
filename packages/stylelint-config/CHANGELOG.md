# @navecss/stylelint-config

## 0.2.2

### Patch Changes

- 4af7a68: State the module format in the README: ES modules with no CommonJS build, `import` and `require()` on Node 22.18 or later (the config is the module's `default` export), and the TypeScript `moduleResolution` settings to use, since under `node10` the config's type is lost.

## 0.2.1

### Patch Changes

- f91723d: `stylelint-declaration-strict-value`, the plugin behind the check that design-system-shaped
  properties use a variable or an admitted keyword, moves from 1.12.1 to 1.13.0. The new version
  adds support for stylelint 18 and changes nothing the configuration relies on.

## 0.2.0

### Minor Changes

- f32850c: `@navecss/stylelint-config` now also flags `outline-style: none`, through the same `declaration-property-value-disallowed-list` rule, with its own message.

## 0.1.0

### Minor Changes

- 6543716: New package: `@navecss/stylelint-config`, a shareable stylelint configuration for a project
  using Nave. Extend it (`{ "extends": ["@navecss/stylelint-config"] }`) to get: `@nave` known to
  stylelint, so it is never reported as an unknown at-rule; a check that colour, spacing, radius,
  typography and a handful of other design-system-shaped properties use a variable, a function
  consuming one, or an admitted keyword, rather than a raw literal; a check that flags
  `outline: none` and `outline: 0`; and `@navecss/declared-custom-properties`, which reports a
  `var(--nave-*)` reference that names nothing declared in your token stylesheet (including one
  nested inside another `var()`'s fallback or inside a custom property's own value) — this passes
  the build and renders nothing otherwise. The default declaration source is `@navecss/tokens`'
  published stylesheet, which this package takes as a peer dependency (`>=0.1.0 <1.0.0`); a rule
  option can name one stylesheet of your own instead, or several, and the declared set is their
  union. See the package README for what it does not check, and how to turn any of it off.

### Patch Changes

- Updated dependencies [314680e]
- Updated dependencies [d88fc5c]
- Updated dependencies [9695371]
  - @navecss/tokens@0.2.0

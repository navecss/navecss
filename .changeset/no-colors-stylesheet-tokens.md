---
'@navecss/tokens': minor
---

Add `@navecss/tokens/no-colors`, a stylesheet with every Nave token except the colours, for a project with its own palette. You write the colours and `color-scheme`; type, spacing, sizes, borders, radii, shadows, opacity, z-index and motion keep following Nave when you upgrade.

```css
@import url('@navecss/core/no-tokens');
@import url('@navecss/tokens/no-colors');
@import url('./styles/colors.css');
```

Keep that order: if your file comes first, Nave's values can win over yours. A colour you leave out has no value, and your build does not report it. The three shadows are black with an alpha; to change one, override its whole value. With no bundler, link `dist/no-colors.css`.

`navecss-tokens validate` takes `--source` more than once and checks the files together, so a file that holds only your colours can pass:

```bash
navecss-tokens validate --source=node_modules/@navecss/tokens/dist/no-colors.css --source=src/styles/colors.css
```

`validate` from `@navecss/tokens/build` takes a list of paths as `source` for the same check.

If you copied Nave's values into your own token file, you can delete the copies and import this stylesheet instead. Nave's spacing, sizes, corners and borders follow the root font size, so a copy in pixels and the token it came from differ on a page whose root is not 16px. "Your own colours" in the README has the whole setup.

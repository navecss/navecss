---
'@navecss/core': patch
---

`navePlugin()`'s return assigns to Vite's `Plugin[]` again on Vite 8.4. Vite 8.4 types the
`sources` of a transform's combined source map as `(string | null)[]`, as the source map format
allows, and the plugin's own type for that map said `string[]`, so
`const plugins: Plugin[] = navePlugin()` failed to type-check with TS2322. Passing it straight to
`defineConfig({ plugins: [navePlugin()] })` type-checked and still does. The plugin's type now
accepts a `null` source too.

At run time, when a stylesheet's source map leads a `@nave` problem to a source it lists as
`null`, the message now names the stylesheet Vite passed, at its position there, with the line
`(position in <file> as processed; the source map names no file for it)`. Before, it named the file
`null`, or `null` under the map's `sourceRoot` when the map had one.

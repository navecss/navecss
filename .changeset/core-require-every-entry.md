---
'@navecss/core': minor
---

Every JavaScript entry point of `@navecss/core` now also loads through `require()` on Node 22.18 or later. `@navecss/core/cx`, `@navecss/core/atoms`, `@navecss/core/vite`, `@navecss/core/lightningcss`, `@navecss/core/check` and `@navecss/core/collect` each gained a `default` export condition beside `import`, naming the same file. Before, a `require()` of any of them failed with `ERR_PACKAGE_PATH_NOT_EXPORTED`, so a CommonJS file, or a tool that loads its configuration through a CommonJS loader, could not use them. `import` is unchanged, and there is still no CommonJS build: `require()` returns the ES module itself. `@navecss/core/postcss` already loaded through `require()` and is unchanged. The README's requirements now say this, with the TypeScript settings that type-check a `require()` of an entry point.

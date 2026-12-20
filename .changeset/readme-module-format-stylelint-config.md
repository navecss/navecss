---
'@navecss/stylelint-config': patch
---

State the module format in the README: ES modules with no CommonJS build, `import` and `require()` on Node 22.18 or later (the config is the module's `default` export), and the TypeScript `moduleResolution` settings to use, since under `node10` the config's type is lost.

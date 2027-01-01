---
'@navecss/prune': patch
---

`oxc-parser`, which reads the modules your entry files import, moves from 0.163.0 to 0.164.0. The
new version refuses a few TypeScript forms the old one let through and TypeScript itself reports as
errors, such as a trailing comma in a list of type arguments. A file that holds one is now reported
as a file the plugin could not read. Nothing changes in how the plugin finds `cx()` calls and
`nave-*` classes.

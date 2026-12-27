---
'@navecss/prune': patch
---

`oxc-parser`, which reads the modules your entry files import, moves from 0.158.0 to 0.163.0. The
new version reads a few TypeScript forms the old one refused, such as type arguments written on a new
line in an `implements` clause, and changes nothing in how the plugin finds `cx()` calls and `nave-*`
classes.

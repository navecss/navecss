---
'@navecss/prune': patch
---

`oxc-parser`, which reads the modules your entry files import, moves from 0.157.0 to 0.158.0. The
new version fixes parser bugs (among them, escaped contextual keywords are now read as names) and
changes nothing in how the plugin finds `cx()` calls and `nave-*` classes.

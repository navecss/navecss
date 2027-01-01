---
'@navecss/prune': patch
---

`oxc-resolver`, which finds the file an import names, moves from 11.25.0 to 11.25.1. On Windows, a
path reached through a symbolic link now keeps the drive letter in the case the link wrote it in. The
files an import resolves to are otherwise the same.

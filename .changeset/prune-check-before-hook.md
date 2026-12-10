---
'@navecss/prune': minor
---

`withNave()` now checks the build's CSS before it runs the `compiler.runAfterProductionCompile`
hook your config or another wrapper set, and runs that hook only if the check passes. In 0.6.0 the
hook ran first, so a hook with an effect outside the build, such as uploading source maps or
creating a release, did that even on a build the check then stopped.

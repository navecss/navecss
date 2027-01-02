---
'@navecss/base-ui': patch
---

The README says what to do if items can be added or removed while a Select is open: set `alignItemWithTrigger={false}` on the `Select.Positioner`, so that the popup opens beside its trigger. A popup that opens over its trigger can go past the edge of the window when its items change, even with a `Select.List`. Some items can then be out of view with no way to scroll to them, including the one the keyboard moves to. No code changes.

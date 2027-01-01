---
'@navecss/tokens': minor
---

Two new colours for a button filled with the danger colour: `--nave-color-feedback-danger-hover` for the fill under the pointer, and `--nave-color-feedback-danger-active` for the fill while pressed. In light they are steps 700 and 800 of the danger scale, darker than `--nave-color-feedback-danger`. In dark they are steps 200 and 150, lighter than it. The label on both is `--nave-color-on-feedback-danger`.

No other colour changes.

- **If you build your tokens with `navecss-tokens build`,** run it again and commit what it writes, so that your file has both.
- **If your `--source` file already has a token that becomes one of these two names,** for example `color.feedback.danger-hover`, that build now stops and writes nothing. Take the token out of the file, and give any token that refers to it a colour of its own. To keep your colour, set the property in your `@layer overrides` instead.
- **If you override `--nave-color-feedback-danger`,** override these two with it. Otherwise a danger button takes your colour at rest, and Nave's under the pointer and while pressed.
- **If you write all the colours yourself in a stylesheet,** as you do with `@navecss/tokens/no-colors`, add both there.

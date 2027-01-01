# @navecss/base-ui

## 0.5.0

### Minor Changes

- fafb986: An empty `Select.ItemIndicator` or `Combobox.ItemIndicator` now shows Nave's tick, in the colour of the
  item's text. Until now it showed Base UI's own default, the character ✔️. Many systems draw that as an
  emoji, which ignores the text's colour and can be nearly invisible in dark mode, so a selected item
  could look unselected. The Listbox, new in this release, draws the same tick.

  **You have nothing to do if** what you put in these indicators draws something, such as an icon or a
  text, or you pass a `render` that has content of its own: they look as before. If you left them empty,
  they show the new tick.

  **Check these if they are in your app:**

  - **An indicator you keep blank on purpose.** It shows the tick now too, whether its children are
    `null`, `false`, `true`, `''`, an empty array or fragment, `undefined` passed as `children`, or a
    component that renders nothing. Hide it with `display: none` on the indicator's `::before`, and show
    what is selected in another way, not by colour alone.
  - **A mark your own CSS draws in an empty indicator.** Both show: hide Nave's in the same way. If yours
    is that `::before`, the two mix: move yours to an element inside the indicator, and Nave then draws
    none.
  - **A fade-out of your own on an empty indicator with `keepMounted`.** Nave's tick goes as soon as the
    item is no longer selected: it does not fade with the indicator, as ✔️ did. For a mark that fades, put
    your own icon in the indicator.
  - **A `render` function that shows the `children` it is given.** With none from you, it now gets `null`
    where it got ✔️. If it puts them inside another element, or does not pass on the other props it is
    given, the item shows no mark at all: draw an icon of your own there.
  - **Tests that look for ✔️** in these indicators. They are empty now.

  Base UI's own parts, imported from `@base-ui/react`, keep their ✔️. Components you copied from the
  registry stay as they are until you run `add` again.

- a2eff26: Base UI's Listbox is now styled: a list of options that is always open, for picking one or several.
  Change `@base-ui/react/listbox` to `@navecss/base-ui/listbox` in your import.

  It needs `@base-ui/react` 1.10 or later, the version that added it, so like the Password Field it is
  imported from its own subpath and `@navecss/base-ui` itself does not export it. Every component but
  these two still works from 1.3. Base UI marks it as a preview and exports it as `ListboxPreview`;
  this package keeps that name. Base UI may change or rename a preview in a minor release, and the
  import can then stop building until a later release of this package follows. The README says how to
  avoid that.

  The items look like the Select's, with the mark of a selected item in a column before the text. The
  stylesheet has two new classes for it: `nave-base-ui-listbox`, a bordered box with the Input's
  corners, which scrolls once you give it a height and in a horizontal list keeps each item on one
  line, and `nave-base-ui-listbox-label`, the space between the label and the list. The shadcn
  registry has a copy of the component too, `base-ui-listbox`, which also needs `@base-ui/react` 1.10
  or later.

  Base UI's Listbox does not work with `Field`, and a form does not send its value. For a choice in a
  form, use the Select.

- c08921f: Nave now draws the arrow and the cross in the parts you leave empty, in the text's colour and as far
  from the edge of a field as its text is:

  - an arrow in `Select.Icon`, `Combobox.Icon`, `Autocomplete.Icon`, `NavigationMenu.Icon`,
    `Select.ScrollUpArrow` and `Select.ScrollDownArrow`
  - a cross in `Combobox.Clear`, `Autocomplete.Clear` and `Combobox.ChipRemove`

  Until now Base UI filled all of these but the last with a character of its own, ▼, ▲ or x, which looked
  different in every font. An empty `Combobox.ChipRemove` showed nothing.

  **You have nothing to do if** what you put in these parts draws something, such as an icon or a text, or
  you pass a `render` that has content of its own: they look as before, except a Select's scroll arrows
  around a `Select.List`, which Nave now places. If you left them empty, they show Nave's symbol. A clear
  button you leave empty is still named "x" when it has no `aria-label`, and an empty `Combobox.ChipRemove`
  still has no name without one.

  **Check these if they are in your app:**

  - **A part you keep blank on purpose.** It shows the arrow or the cross now, whether its children are
    `null`, `false`, `true`, `''`, an empty array or fragment, `undefined` passed as `children`, or a
    component that renders nothing. Hide it with `display: none` on the part's `::before` and `::after`. A
    button you hide it in still works, so show an icon of your own there and give the button an
    `aria-label`: hiding the cross of a clear button also removes the name "x".
  - **A symbol your own CSS draws in an empty part.** If it is a background, both show. If it is a mask, it
    cuts Nave's symbol. Hide Nave's as above, with the `aria-label`. If it is the part's `::before` or
    `::after`, the two mix, and hiding Nave's would hide yours too: move yours to an element inside the
    part, and Nave then draws none. A clear button that holds only that element has no name "x" either, so
    give it an `aria-label` too.
  - **CSS that hid or changed Base UI's character**, such as `font-size: 0` or `color: transparent`. A font
    size no longer changes the symbol, and `color` still does.
  - **The scroll arrows of a Select.** Left empty, each is now at least 1.5rem by 1.5rem, with the arrow in
    the middle. Your own background and any larger size still win. For a smaller one, set `min-inline-size`
    and `min-block-size` too.
  - **A `render` function that shows the `children` it is given.** With none from you, it now gets `null`
    where it got the character. If it puts them inside another element, or does not pass on the other props
    it is given, the part shows no symbol at all, and a clear button without an `aria-label` has no name:
    draw an icon of your own there, and give the button an `aria-label`.
  - **Tests that look for ▼, ▲ or x** in these parts. They are empty now.
  - **The empty `Combobox.ChipRemove`.** The button now reaches `--nave-spacing-control-xs` (4px at a 16px
    root) further towards the end of its chip, so the chip is that much narrower. A `margin-inline-end` of
    your own still wins.

  Base UI's own parts, imported from `@base-ui/react`, keep their characters. Components you copied from
  the registry stay as they are until you run `add` again.

- 79db92f: Base UI's Password Field is now styled: a password input with a button that shows and hides what was
  typed. Change `@base-ui/react/password-field` to `@navecss/base-ui/password-field` in your import.

  It needs `@base-ui/react` 1.10 or later, the version that added it. The package's peer range does not
  change, and nothing changes for an app that does not import it. Because an app on an older Base UI
  does not have the module, `@navecss/base-ui` itself does not export the Password Field: import it
  from its own subpath.

  Base UI marks the component as a preview and exports it as `PasswordFieldPreview`; this package keeps
  that name. Base UI may change or rename a preview in a minor release, and the import can then stop
  building until a later release of this package follows. The README says how to avoid that.

  The field takes the Number Field's look and the toggle the Combobox trigger's, so the stylesheet does
  not change. The shadcn registry has a copy of it too, `base-ui-password-field`, which also needs
  `@base-ui/react` 1.10 or later.

- 247d260: The popups of Select, Combobox, Autocomplete and Preview Card now open and close at once, with no
  fade, when Base UI marks the change as instant, as Menu and Popover already do. Every other open and
  close fades as before (100ms with the shipped tokens).

  - Preview Card, from Base UI 1.3.0: a card opened by keyboard focus no longer fades in. Closing with
    Escape no longer fades, and neither does tabbing away or clicking outside a card that was opened
    by focus. A card opened by hover still fades in.
  - Select, Combobox and Autocomplete, from Base UI 1.10.0: opening with the keyboard, picking an
    option with Enter and closing with Escape no longer fade. Typing to open, opening or picking with
    a pointer, clicking outside and tabbing away still fade. Earlier Base UI versions do not mark
    these three, so they behave as before.

  **Check these if they are in your app:**

  - **CSS or tests that name Nave's own class on one of these popups.** They no longer carry
    `nave-base-ui-popup-fade`; they carry `nave-base-ui-popup-motion`. Nave's classes are internal and
    a release can change them. Pass a `className` of your own to the part and use that.
  - **Components you copied from the registry.** They stay as they are until you run `add` again.

- 24e971d: Nave now places the scroll arrows of a Select. Put `Select.ScrollUpArrow` and `Select.ScrollDownArrow`
  around the `Select.List`, all three directly inside the `Select.Popup`. Each arrow lies along its edge of
  the popup, as wide as the popup and with its background. Until now they had no place, and showed over the
  items or beside them. As before, they show while the list itself scrolls, as it does in a long Select
  that opens over its trigger, and never when the Select is opened by touch.

  It also fixes a long Select that opens over its trigger and has a `Select.List`, **with or without scroll
  arrows**. Its popup was cut to the height left below the trigger, so the chosen item could open tens of
  pixels away from the trigger's text. The popup now takes the height Base UI gives it, up to the height of
  the window, and the chosen item lines up with the trigger's text. There is one exception: with scroll
  arrows and a trigger near the top of the window, the item opens lower, by up to about 15px at the default
  text size, to stay clear of the up arrow. At larger text sizes it moves further, and near the bottom of the
  window it can open higher, to stay clear of the down arrow.

  **Check these if they are in your app:**

  - **Anything you place outside the popup from within it**, such as a scroll arrow above its edge. In a
    Select with a `Select.List`, it is now cut off while the popup is open over its trigger, because the popup
    is `position: relative` there.
  - **Anything else in the popup beside the list and the arrows**, such as a header or a search field. It now
    goes under an arrow.
  - **Scroll arrows you place yourself.** What you do not set now comes from Nave: the arrow is as wide as the
    popup, 1.5rem high, `display: flex`, and against its edge. Your own background and any larger size still
    win. To make an arrow you leave empty smaller, set `min-inline-size` and `min-block-size` too. Your
    position still wins, with one addition: with `right`, also set `left: auto`; with `bottom` on the up
    arrow, `top: auto`; with `top` on the down arrow, `bottom: auto`; and in a right-to-left page, with
    `left`, `right: auto`. If your arrows are taller than Nave's, set `scroll-padding-block` to their height
    on the `Select.List`.
  - **The top of the list under your own up arrow**, for example a fade. While that arrow shows, the
    top of the list is cut off, wherever you put the arrow: about the first 1.6rem in a popup over its trigger
    with only the list and the arrows in it, and about 1.2rem in a popup beside its trigger or with something
    else in it. Set `clip-path: none` on the `Select.List` to undo it. The cut fits Nave's own padding and
    arrow height: if you change either, items can show over the arrow's lower edge.
  - **Scroll arrows with `keepMounted`.** One is now hidden when there is nothing to scroll to, or when the
    Select is opened by touch.
  - **A height you count on for a long Select.** It can now be as tall as the window. To limit it, set
    `alignItemWithTrigger={false}` on the `Select.Positioner` and
    `max-height: min(20rem, var(--available-height))` on the `Select.Popup`, with your own height in place of
    `20rem`. Keep the `min()`: with a height alone, the popup can reach outside a short window, and the item the
    keyboard moves to with it. The popup then opens beside its trigger, and scroll arrows show only if the
    `Select.List` is what scrolls. A `max-height` in pixels without that prop is kept too, but the popup can
    open away from its trigger.

  Nothing changes for scroll arrows without a `Select.List`, for the height of a popup that opens beside its
  trigger, or for the other components. Components you copied from the registry stay as they are until you run `add` again.

- 37c6529: When a Select opens over its trigger and its popup holds only a `Select.List` and its scroll arrows, the
  focus ring of every item now shows on all four sides. Until now the list cut off its left and right sides,
  the top of the first item's ring and the bottom of the last one's.

  To make room for the ring, the popup's padding is now on the `Select.List` while the popup is open over its
  trigger. The popup and its items stay where they were, with one exception: a Select whose items, labels and
  separators together are less than 100px tall, which is up to three items at the default sizes, can open
  beside its trigger when the trigger is near the top or bottom of the window. There it used to open over the
  trigger, cut short.

  **Check these in your app, for a Select whose popup holds only the list and any scroll arrows:**

  - **Your own padding on `Select.Popup`.** Over the trigger, Nave's padding on the list is now added to it.
    Set `padding: 0` on the popup and put your padding on the `Select.List`. Keep it at
    `max(6px, 0.375rem)` or more, or the ring can be cut off again:

    ```css
    @layer components.consumer {
      .my-popup {
        padding: 0;
      }
      .my-list {
        padding: 0.5rem;
      }
    }
    ```

  - **Your own padding on `Select.List`.** Over the trigger it now replaces Nave's padding, where it used to be
    added to the popup's. Keep it at `max(6px, 0.375rem)` or more here too. That includes a `padding: 0`,
    set on the list or on every `ul` if you render the list as one: with it, the ring of every item is cut off.
  - **A `Select.List` you render as a `ul`, with no padding of your own.** Nave's padding replaces the
    browser's, so over the trigger the items lose the browser's 40px indent. The popup gets narrower, its items
    get wider, or both, by 40px together, depending on the width of the trigger. With scroll arrows, also set
    `margin: 0` on the `ul`. The browser's own margins put the list out of line with the arrows, and the item
    the keyboard moves to can go partly under one, as before.
  - **Negative margins you set on the `Select.List` to show the ring.** Remove them, or its sides are cut off
    again.
  - **`clip-path: none` on the `Select.List`**, set to undo the cut under the up arrow. It now also undoes the
    one at the list's bottom edge, which hides what shows past the down arrow.
  - **A long Select without scroll arrows.** Its items now scroll up to the popup's border, as they do in a
    popup beside its trigger, and so does a scrollbar that takes up space.

  If the popup holds anything else, such as a header, or a `Select.List` inside another element, nothing
  changes, and the list still cuts off the ring as before. Nothing changes in a popup that opens beside its
  trigger either.

  Components you copied from the registry stay as they are until you run `add` again. In a new copy, while
  the popup is open over its trigger with only the list and any scroll arrows in it, a class of your own does
  not change the padding of the popup or the list: change it in the copy's `.module.css`.

- 18f4e12: The marks of selected and checked items now line up in one column before the text, in the Select, the
  Combobox, the Menu and the Context Menu. Until now each mark sat where you wrote it, so marks after
  the text were all in different places.

  **You have nothing to do if** every item that can be selected or checked has an indicator with an icon
  up to 1rem wide, and you neither style the items or the indicators yourself nor pass `keepMounted`.
  What you will see:

  - **Every Select, Combobox, checkbox and radio item keeps room for the mark**, selected or not. Text
    that had no mark before it starts 1.375rem further in: `--nave-size-icon-sm` plus
    `--nave-spacing-control-sm`, so another length if you set those tokens. A popup as wide as its
    longest item can get wider by as much.
  - **In a menu with checkbox or radio items, the other items keep the room too.** A menu with neither
    looks as it did, and so does the Autocomplete, whose items have no indicator.
  - **A Select's popup opens 1.375rem further toward the start**, so that the chosen item still covers
    the value. It stays where it was if you write the mark before the text and a value is chosen. When
    the trigger is less than about 2rem from that edge of the window, there is no space for this, and the
    item's text sits to the side of the value.

  **Check these if they are in your app.** The README says what to write, under "Selected items":

  - **An empty indicator in a Menu or a Context Menu.** It now shows a mark while its item is checked: a
    tick in a checkbox item, a dot in a radio item. Until now it showed nothing. If your own CSS draws a
    mark there, both show: hide Nave's with `display: none` on the indicator's `::before`. If yours is
    that `::before`, the two mix: move yours to an element inside the indicator, and Nave then draws none.
  - **Items with no indicator, and the cells of a `grid` Combobox.** They keep the room too. Take it out
    with the README's rule.
  - **An indicator you place yourself, or one wider than 1rem, such as a word.** It is now in the column,
    in a box 1rem wide: a margin no longer pushes it to the far end, and a word runs over the text. The
    same rule puts it back where you wrote it, with `position: static` and `inline-size: auto`.
  - **Items you lay out yourself** with `justify-content`, `flex-direction: column` or `display: block`.
    The text or the mark moves. Take the room out there too.
  - **Content of your own in an item's `::before`, or in a `Combobox.Item`'s `::after`.** The room is
    drawn there now, so your content sits at the start, squeezed into 1rem. Write it as an element inside
    the item instead.
  - **A background on items, such as the selected ones.** It can now cover the edge of the focus ring on
    the item before it, as it already did in the Combobox. Give the focused item `position: relative` and
    `z-index: 1`.
  - **Indicators with `keepMounted`.** They are now hidden while their item is not selected or checked. If
    you draw something there on purpose, such as an empty box, set `visibility: visible` on them.

  Components you copied from the registry stay as they are until you run `add` again.

- c207375: The input of a Number Field, Password Field, Combobox or Autocomplete now has rounded corners that
  follow its box. Its focus ring follows the same corners. When the browser colours the input, as
  autofill does, the colour no longer covers the corners of the border. An input with a button on both
  sides keeps square corners.

  If you copied one of these components into your project, copy it again to get the fix.

- c207375: A Combobox or Autocomplete field no longer moves its content when it turns invalid, and one that
  holds chips no longer grows. The invalid border is thicker than the resting one, and `InputGroup` now
  keeps room for the difference, as the Number Field already did.

  Making that room moves a few things in a valid field too. With a 16px root:

  - The trigger and the clear button in an `InputGroup` sit 1px further in and are 2px shorter: in a
    field one row high, 36px where they were 38px. The field keeps its height, unless a chip or the
    input had only just wrapped and now fits: it can then be shorter. A field that holds chips and is
    sized by its content is 2px narrower.
  - Text typed after chips starts 1px closer to them.
  - A Number Field's text starts 1px closer to the border, in line with an Input's. A Number Field
    sized by its content is 2px narrower.
  - A Combobox or Autocomplete `Input` outside an `InputGroup` has 1px less padding on its left and
    right, and `Chips` outside one 1px less on every side.

  These lengths grow with the root font size, as the borders do. At a root of 13px or less, a valid
  field with chips that wraps as before is taller, by at most 2px, because the room for a chip's focus
  ring has a minimum. A chip that only just fitted can now wrap there, which can make the field taller
  still.

  If you override `--nave-border-width-sm` or `--nave-border-width-mark`, give the value a unit, on
  zero too. A bare `0` now removes the padding around the text and the chips in these fields. Write
  `0px`.

  If you copied one of these components into your project, copy it again to get the fix.

- dc054b0: The components' spacing, corners, borders, focus ring and popup arrows now follow the page's root font size, as their text and control sizes already did. With a 16px root, the browsers' default, and no override of Nave's tokens, this changes no size.

  - **Tokens.** Spacing, corners and borders follow through `@navecss/tokens`, so upgrade the two together. The `@navecss/tokens` notes for that release cover pages that set `html { font-size: 62.5% }`. Give an override a unit, on zero too: a bare `0`, which used to work, now removes the gaps and padding described below, and a dialog's maximum width. Write `0px`.
  - **Arrows.** A popup's arrow is `0.5rem` where it was `8px`. A `sideOffset` you pass is in pixels and does not grow with it: with `sideOffset={8}`, the arrow overlaps the trigger at a 24px root. Pass a larger one if your pages have a root that size. With `html { font-size: 62.5% }`, an arrow is 5px and no token sets it. For 8px, give the arrow a class of your own: `0.8rem` for `inline-size` and `block-size`, and `-0.4rem` for the offset Nave sets on each side, such as `top` under `[data-side='bottom']`.
  - **Focus ring.** Its offset is `round(down, max(2px, 0.125rem), 1px)` where it was `2px`, on every control and on the active option in Combobox and Autocomplete.
  - **Room for the ring.** Where the ring needs a gap or padding, it is now at least 4px, and at least 6px inside a list popup, even if you set `--nave-spacing-control-xs` or `--nave-spacing-control-sm` to a lower length. Setting them to `0px` no longer makes the controls of a Toolbar, for one, touch: set `gap` in a class of your own.
  - **Dialog and Alert Dialog.** On a narrow window, their padding and their distance from the window's edge stop at 24px, or at 6% of the window's width if that is more. You see it at a large root, or if you set `--nave-spacing-content-lg` above 24px.

  Components you copied from the registry keep the arrow, the ring offset and the gaps they were copied with. Run `add` again to take these rules.

### Patch Changes

- 2e6ee5c: Base UI 1.10.0 is now tested, alongside every minor from 1.3.0 to 1.9.0. The components this package
  already styles get no new parts or functions: the ones Base UI 1.10.0 adds to them are left out,
  because this package supports Base UI from 1.3 and an app on an older Base UI would fail to build on
  a name it does not export. The README lists what is left out:

  - The Select's filtering parts, `Select.FilterProvider`, `Select.Input`, `Select.Clear`,
    `Select.Empty` and `Select.useFilter`, which Base UI marks as a preview. Import them from
    `@base-ui/react/select`; Nave does not style them.
  - The objects that name the data attributes of more parts, such as `ComboboxChipDataAttributes`.
    They come through as types only; import their values from Base UI.
  - Four types under a part: `Select.Root.HighlightEventDetails`, `Select.Root.HighlightEventReason`,
    and the type parameter of `Menu.RadioGroup.Props` and `ContextMenu.RadioGroup.Props`. Their flat
    names, such as `SelectRootHighlightEventDetails` and `MenuRadioGroupProps<Value>`, work from this
    package.

- 0f40941: A Checkbox or a Radio whose indicator has `keepMounted` no longer looks checked while it is not. Base UI
  keeps that indicator on the page all the time, and Nave drew its tick or its dot in it all the time too.
  The mark is now hidden while the control is unchecked, as it now is in a Select's or a Menu's items.

  You have nothing to do if you do not pass `keepMounted` to these indicators. If you do, the README has more
  under "Checkbox and Radio marks":

  - **A CSS fade-out on the indicator itself still shows**, and the dash of an indeterminate Checkbox does too.
    If the fade is on `[data-ending-style]`, transition `opacity` only: with `all`, or with `visibility` in the
    list, the mark comes back for as long as the fade lasted, then goes. Do not fade out the mark of a
    Checkbox that can be indeterminate: once it is unchecked, its dash turns into a tick until the fade ends.
  - **If you fade the mark out with JavaScript instead**, set `visibility: visible` on the indicator with a
    class of your own, end the fade at `opacity: 0`, start there too while the indicator has
    `data-unchecked`, and go back to `opacity: 1` when it loses that attribute. Otherwise the control can
    look checked while it is not, or show no mark while it is.
  - **If you draw something there on purpose while the control is unchecked**, it is hidden now too. The
    README has the CSS that shows it, and takes away Nave's own tick or dot in that state.

  The README's Combobox example now names its input and the button that opens the list, with `aria-label`.
  If you copied that example, add both names to yours: without them, a screen reader does not say what the
  field is for, and announces the button only as a button.

  Components you copied from the registry stay as they are until you run `add` again.

## 0.4.1

### Patch Changes

- 4af7a68: State the module format in the README: ES modules with no CommonJS build, `import` and `require()` on Node 22.18 or later, and the TypeScript `moduleResolution` settings that find the types.

## 0.4.0

### Minor Changes

- 988a48b: The Button's default variant and the Toggle gain a hover and press fill. Until now only the `primary` and `ghost` variants changed under the pointer; a button with no `variant`, or `variant="secondary"`, did nothing. It now takes `--nave-color-action-secondary-hover` under the pointer and `--nave-color-action-secondary-active` while pressed, on the fill only, so the text stays `--nave-color-content-primary` and the border stays `--nave-color-border-control`. This reaches the twelve parts that carry the button's class (`Button`, `Toolbar.Button`, `Dialog.Trigger`, `Dialog.Close`, `AlertDialog.Trigger`, `AlertDialog.Close`, `Popover.Trigger`, `Popover.Close`, `Menu.Trigger`, `Tooltip.Trigger`, `Toast.Action` and `Toast.Close`) and the Toggle, which takes the same fills pressed or not. A disabled part takes neither, and the `primary` and `ghost` variants are untouched. The shadcn registry's copies of these components carry the same rules; a file you copied with an earlier release keeps its own.

  The peer range of `@navecss/tokens` is raised from `>=0.4.0 <1.0.0` to `>=0.5.0 <1.0.0`, because the two colours exist from `@navecss/tokens` 0.5.0. On 0.4.x the fill would go transparent under the pointer.

  After upgrading, re-run `navecss-tokens build` and commit what it writes, or a committed tokens file renders the secondary button with a transparent fill under the pointer and while pressed.

  If you supply your own full colour set (the fifth rung of the theming ladder), it must now supply `--nave-color-action-secondary-hover` and `--nave-color-action-secondary-active` as well. If you override `--nave-color-action-secondary`, override these two with it, or the states keep Nave's colours over yours.

### Patch Changes

- 20be3b8: A `ghost` button now keeps its fill while open only when what it opens is a menu, a popover or a dialog. The fill was keyed on `aria-expanded="true"` alone, so a ghost button used as the trigger of a `Collapsible`, an `Accordion`, a `NavigationMenu` or a `Select` held the same fill for as long as it was open, though the fill was only meant to mark an open menu, popover or dialog. On a `Collapsible` or `Accordion` trigger it reads as a pressed button, and while the section stays open a keyboard user can move focus to a neighbouring control, whose focus ring then lands on the held fill wherever the two sit closer together than the ring reaches; with the default tokens, in the dark scheme, that ring is below 3:1 against the fill. The key now also requires `aria-haspopup` to be `menu`, `true` or `dialog`, which Base UI sets on the `Menu`, `Popover`, `Dialog` and `Alert Dialog` triggers (including the `Menu.Trigger` in a Menubar), so those keep the fill. The other triggers show none while open, and still fill under the pointer and while pressed.

## 0.3.0

### Minor Changes

- f32850c: Ship a shadcn registry of the components the package styles. `dist/registry/` holds one item for each styled component and a `registry.json`, generated by the build from the same source as the package. `npx shadcn add ./node_modules/@navecss/base-ui/dist/registry/base-ui-dialog.json` copies a component's files into a project that has no Tailwind and no `components.json`, and the copy's rules can then be changed in the copy. The package's exports, wrappers and stylesheet are unchanged. See "Copy a component into your project" in the README.

### Patch Changes

- 07cb124: Base UI 1.9.0 is now tested, alongside every minor from 1.3.0 to 1.8.0. The wrappers do not change:
  everything Base UI 1.9.0 adds is left out, because this package supports Base UI from 1.3 and an app
  on an older Base UI would fail to build on a name it does not export. The README lists what that
  leaves out:

  - The Menu's filtering parts, `Menu.FilterProvider`, `Menu.Input`, `Menu.List`, `Menu.Empty`,
    `Menu.Clear` and `Menu.useFilter`, which Base UI marks as a preview. Import them from
    `@base-ui/react/menu`; Nave does not style them.
  - The objects that name each part's data attributes and CSS variables, such as
    `DialogPopupDataAttributes`. They come through as types only; import their values from Base UI.
  - Five types under a part: `OpenChangeEventDetails` under the roots of Select, Combobox and
    Autocomplete, and `Menu.Root.HighlightEventDetails` and `Menu.Root.HighlightEventReason`. Their
    flat names, such as `SelectRootOpenChangeEventDetails` and `MenuRootHighlightEventDetails`, work
    from this package.

- 61819ac: Combobox: `Combobox.createItems` is no longer exported. Base UI added `createItems` in 1.8.0, and
  this package supports Base UI from 1.3, so on Base UI 1.3 to 1.7 the Combobox in 0.2.0 read a name
  that Base UI does not export. webpack 5 stops the build on that, and so does `next build --webpack`,
  for every app that imports Combobox from `@navecss/base-ui` or `@navecss/base-ui/combobox`, whether
  or not the app calls `createItems`. Vite 7 and 8 only warned; esbuild and Turbopack stayed silent.
  The 0.2.0 notes called this a harmless bundler warning; under webpack it is a failed build.

  If you never called `Combobox.createItems`, updating is the whole fix. If you did (it works on Base
  UI 1.8.0 or later), import it from Base UI and pass the result to `items` on this package's
  `Combobox.Root`:

  ```ts
  import { Combobox as BaseCombobox } from '@base-ui/react/combobox'

  const fruits = BaseCombobox.createItems(items, { getValue, getLabel })
  ```

  A test now checks every name the built wrappers read from Base UI against what Base UI 1.3.0
  exports, so a name that only a later Base UI exports is caught before release.

- f32850c: A side-effect import of `@navecss/base-ui/styles.css` now type-checks under TypeScript's default side-effect import check. TypeScript 6 refused it with error 2882 because the entry point named a stylesheet and no declaration file. The export now names a declaration file that exports nothing, next to the stylesheet.
- bbaf256: A disabled `Accordion.Trigger` or `Collapsible.Trigger` now takes the disabled colour and the
  `not-allowed` cursor on Base UI 1.9.0. From 1.9.0 a trigger that renders a native `<button>`, as it
  does by default, is disabled with the `disabled` attribute and no longer carries
  `aria-disabled="true"`, so the stylesheet's rule, which only matched `aria-disabled`, left it with
  the enabled colour and a pointer cursor. The rule now matches `:disabled` as well.

  For a trigger that Base UI disables, nothing changes on Base UI 1.3.0 to 1.8.0, which mark it with
  `aria-disabled`, and nothing changes for a trigger rendered as another element
  (`nativeButton={false}`), which carries `aria-disabled` at every version. One case changes on every
  version: an enabled trigger that renders its default native `<button>` inside a
  `<fieldset disabled>`. The browser disables that button even though Base UI does not, so it now
  takes the disabled colour and the `not-allowed` cursor where it used to keep the enabled colour and
  a pointer cursor, which is how Nave's `Button` already looks inside a disabled fieldset. A trigger
  in the fieldset's first `<legend>` is not disabled by the browser and keeps the enabled colour and
  pointer cursor.

- 6598ef5: A Server Component can use a namespace such as `Dialog` again.

  0.2.0 put `'use client'` on each subpath's entry module as well as on its parts module, so
  `import { Dialog } from '@navecss/base-ui/dialog'` made `Dialog` itself one client reference, and a
  Next.js App Router page without a directive that rendered `<Dialog.Root>` failed `next build` under
  both Turbopack and webpack. The 27 subpaths that export a namespace were affected. The directive now
  sits on the parts modules only, as it does in Base UI, and on none of the entry modules or the
  package root, so the prefix swap works in a Server Component as it does in a client one.

- 01b7705: The built stylesheet's bytes change and no computed value does. `@navecss/base-ui/styles.css` is
  built through `@nave`, which now expands each atom where the directive is written, so where a
  role has blocks of its own, `focusRing`'s `outline: none` moves: it now sits in an `& { }` rule
  after those blocks. What a page shows is the same.

## 0.2.0

### Minor Changes

- c20ff6d: Seven more components: Toast, Navigation Menu, Scroll Area, Meter, Progress, Avatar and Separator.

  `@navecss/base-ui/toast`, `/navigation-menu`, `/scroll-area`, `/meter`, `/progress`, `/avatar` and
  `/separator` each re-export every part and every type of their Base UI subpath, with Nave's classes
  on the parts the package styles. The package now wraps 36 components.

  Toasts are a plain list fixed to the bottom corner of the window, above Nave's dialogs and popups,
  and they fade in and out. An anchored toast is the exception: Base UI places it beside its anchor,
  still above Nave's dialogs and popups. Toasts beyond the provider's `limit`, which Base UI makes
  inert, are hidden. `Toast.Action` and `Toast.Close` join the Button family. The Navigation Menu's
  trigger has a quieter look of its own, its panel fades in, and the link for the current page, the
  one with `aria-current="page"`, gets a thicker underline. Scroll Area paints the scrollbar of each
  direction that can scroll as a 1.5rem strip and does not fade it out, because Base UI hides the
  browser's own. Meter and Progress share one bar: an outlined track with a solid fill, and only the
  track for an indeterminate Progress. `Avatar.Root` takes a `size` of `'sm'`, `'md'` or `'lg'`.
  `Separator` is the separator the Toolbar already uses. As with the earlier components, the types
  under a part take their names and type parameters from Base UI 1.3, so `NavigationMenu.Root.Value`
  and the type parameter of `NavigationMenu.Root.Props` do not come through: use
  `NavigationMenuRootProps<Value>` and `NavigationMenuRoot.Value<Value>` from
  `@navecss/base-ui/navigation-menu`.

  The stylesheet now sets one `z-index`, on the toast area, from `--nave-layer-toast`. All the motion
  the new styles add is switched off under `prefers-reduced-motion`, even when you have changed Nave's
  motion tokens. The README says how to set up Toast and Navigation Menu and what to give the viewport
  of a Scroll Area.

- 3fd5a57: Six more components, and the pieces the first release left unpainted.

  `@navecss/base-ui/alert-dialog`, `/context-menu`, `/menubar`, `/preview-card`, `/combobox` and
  `/autocomplete` each re-export every part of their Base UI subpath, with Nave's classes on the parts
  the package styles, and the types Base UI exports beside them. The types under a part, such as
  `Menu.Item.Props`, take their names and type parameters from Base UI 1.3, the oldest version the
  package supports, so two that Base UI added up to 1.8.0 do not come through:
  `ContextMenu.Root.Actions`, and the third type parameter of `Combobox.Root.Props`, `Item`. Import
  `ContextMenuRootActions` and `ComboboxRootProps<Value, Multiple, Item>` from the same subpath
  instead. On Base UI 1.3 to 1.7, Combobox's `createItems` is `undefined`, as it is in Base UI, and
  a build that imports the package root or `@navecss/base-ui/combobox` may print a harmless bundler
  warning about it. The package now wraps 29 components. Alert Dialog's trigger and close join the
  Button family, and a Menubar's menus come from `@navecss/base-ui/menu`.

  Button, Toolbar.Button and the other members of the family take a third variant, `ghost`: no fill
  or border at rest, the new highlight fill under the pointer and while its menu is showing.

  Menu, Context Menu and Select items fill when highlighted. Combobox and Autocomplete mark the
  option that Enter will choose with the same ring Nave draws around a focused control, because focus
  stays in the text field. Alert Dialog's backdrop is painted with a scrim. Popups fade in and out,
  tooltips fade, and the tab indicator slides; all of it is switched off under
  `prefers-reduced-motion`, even when you have changed Nave's motion tokens. Motion you add or
  restyle yourself is yours to switch off. Arrows take the logical start and end sides.

  Two kinds of type the first release left out now resolve through the package as they do through
  Base UI: a part that Base UI also exports as a type, such as `Dialog.Trigger`, and the type names
  a component namespace exports only as types, `Field.ValidityData` and `Toolbar.Orientation`.

  It needs `@navecss/tokens` 0.4.0 or later (the release that adds `--nave-color-action-highlight` and
  `--nave-color-backdrop-modal`).

## 0.1.0

### Minor Changes

- 13bbd47: First release. `@navecss/base-ui` is Base UI's own components, pre-styled with Nave's tokens: change
  `@base-ui/react/<component>` to `@navecss/base-ui/<component>` in an import, import one stylesheet
  after Nave's tokens, and every part keeps Base UI's props, types, refs and behaviour while gaining
  Nave's styling. It covers 23 components: Dialog, Popover, Menu, Select, Tooltip, Accordion,
  Collapsible, Tabs, Button, Input, Number Field, Field, Fieldset, Form, Checkbox, Checkbox Group,
  Radio, Radio Group, Switch, Slider, Toggle, Toggle Group and Toolbar. Buttons, and the triggers and
  close parts of the overlays, take `variant` (`secondary` or `primary`) and `size` (`md` or `sm`).

  A class you pass to any part wins over the package's rules in every state, because they sit in
  `components.nave` and yours go in `components.consumer`. The stylesheet needs no build plugin, and
  the package adds no JavaScript that computes a style.

  It needs `@base-ui/react` 1.3 or later in the 1.x line, React 18 or 19, and `@navecss/tokens` 0.3.0
  or later (the release that adds `--nave-border-width-mark`, which a checked Checkbox draws its mark
  with).

  `@navecss/bridge`, a private placeholder that was never published, is removed.

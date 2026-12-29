# Style guide

How the app looks, and the shared component to use for each job. **Read it before any UI work.** The
aim is one application that looks like one application. It was started on 2026-12-22 from what most
of the app already does, so older screens still break some of it (see "Known exceptions").

## The rules

1. **Reuse first.** Look in the table below, then in `src/components`, before writing any UI. If a
   shared component nearly fits, extend it; do not make a second one.
2. **A second use makes it shared.** When a feature needs something another feature has, move it to
   `src/components` and use it in both places.
3. **Push back.** If a request goes against this guide (a new blue, a second kind of pop-up, a
   one-off button), say so before building: name the rule, and offer the version that follows it. If
   Josh still wants it, build it, and update this guide in the same commit so that it becomes the rule.
4. **Keep it current.** A new or changed shared component updates this file in the same commit.
5. **Leave it better.** When you change a screen that breaks a rule, fix the part you are touching.
   Do not restyle the rest of the screen unasked.

`src/styleGuide.test.ts` checks the rules a machine can check, and fails when a file gets worse.

## Which component

| To show                             | Use                                                  | Never                                        |
| ----------------------------------- | ---------------------------------------------------- | -------------------------------------------- |
| An image, video or PDF, full screen | `media/MediaViewer`                                  | A new lightbox, a `Dialog` around an `<img>` |
| A small picture of a file           | `media/MediaThumbnail`                               | Your own `<video>`                           |
| A file in a list or a message       | `media/FileCard`, icons from `media/fileKindIcon`    | Your own icon and color per file type        |
| An audio file                       | `media/AudioCard`                                    | Your own `<audio>`                           |
| A link to a YouTube or Loom video   | `media/VideoLinkCard`, with `videoLinksOf`           | Your own `<iframe>`                          |
| Text people wrote, with links       | `LinkedText`                                         | Your own link pattern                        |
| Files dropped on an area            | `media/useFileDrop` with `FileDropOverlay`           | Your own drag counters                       |
| The main action                     | `PrimaryButton`                                      | A `<button>` painted dark blue               |
| Any other button                    | `ui/button` (`outline`, `ghost`)                     |                                              |
| A window over the page              | `ui/dialog`                                          | `fixed inset-0`                              |
| "Are you sure?"                     | `ui/alert-dialog`                                    | `confirm()`                                  |
| A menu of actions                   | `ui/dropdown-menu`; on right click `ui/context-menu` |                                              |
| Picking one value                   | `DropDown`; `SearchableSelect` when the list is long | A native `<select>`                          |
| Picking several values              | `MultiSelect`                                        |                                              |
| A small panel tied to a button      | `ui/popover`                                         |                                              |
| Text on hover                       | `AppTooltip`; `InfoTooltip` for an "i" that explains | The `title` attribute                        |
| Something worked, or failed         | `createSuccessToast`, `createErrorToastNoThrow`      | `alert()`                                    |
| The top of a page                   | `PageHeader`, `PageHeaderWithBreadCrumbs`            | Your own `<h1>`                              |
| Tabs                                | `ui/tabs`                                            |                                              |
| A table of rows                     | `DataTable`, `Pagination`                            |                                              |
| Loading                             | `LoadingSpinner`; in a button, its `loading` prop    |                                              |
| A count on an icon or a tab         | `CountBadge`                                         |                                              |
| A chat or text message              | `MessageRow`, `MessageDivider` for a day             | Bubbles, a side for each person              |
| Money, percentages, an address      | `CentsInput`, `InputPercents`, `AddressAutoComplete` | A plain number or text input                 |
| A contact, company or venue         | `ContactPicker`, `CompanyPicker`, `VenuePicker`      |                                              |
| An icon                             | `lucide-react`                                       | Another icon set, an emoji as an icon        |

Paths are under `src/components`. Watch out: `createErrorToast` also **throws**. Use
`createErrorToastNoThrow` unless you want to stop there.

## Files, images and videos

- **Images, videos and PDFs always open in `MediaViewer`**, everywhere in the app. It has the
  download button (left out when an item has no `downloadUrl`, as for a GIF), click to zoom, previous and next, the keyboard, and sits above every window.
- An iPhone's **HEIC and HEIF** photos show like any other image: `MediaThumbnail` and `MediaViewer`
  convert them where the browser cannot (`src/lib/files/heic.ts`). A plain `<img>` does not.
- **Audio files play in their `AudioCard`**, not in the viewer. One plays at a time.
- **YouTube and Loom links play in their `VideoLinkCard`**, in place, not in the viewer: it is the other
  site's own player, and it only loads after a click.
- What a file is, its size in words and its storage name come from `src/lib/files/files.ts`. A type
  the viewer cannot show downloads when it is clicked.
- Wherever files are added, offer all three: the file picker, drag and drop, and, where there is a
  text box, paste.
- `storage.objects` has a global policy that lets every signed-in user do everything. An ordinary
  policy on a new private bucket protects **nothing**: write `AS RESTRICTIVE` ones, as in
  `20261222130000_conversation_message_attachments.sql`, and test them.

## Color

Use the names, never a hex value in a class.

| For                        | Class                                                               |
| -------------------------- | ------------------------------------------------------------------- |
| Brand, main action, titles | `darkBlue`, with `lightBlue` on hover                               |
| Links, keyboard focus ring | `lightBlue`                                                         |
| Focus of a text box, "on"  | `greenAccent`                                                       |
| Text                       | `text-gray-900`; secondary `-700`, quiet `-500`, placeholder `-400` |
| Lines                      | `border-gray-200`; around an input `border-gray-300`                |
| Backgrounds                | white; a page or a header row `bg-gray-50`; hover `bg-gray-100`     |
| Error                      | `text-red-600` on `bg-red-50`                                       |
| Delete button in a dialog  | `bg-red-800`, `hover:bg-red-900`                                    |
| Success, warning, info     | `green`, `amber`, `blue`: `-700` text on `-50`                      |

Gray means Tailwind's `gray`, not `slate`, `zinc` or `neutral`. The `rm-*` colors belong to
`/roadmap` and the components built for it. A color must never be the only sign of something: add
a word or an icon.

## Dark theme

The sidebar switch (System, Light, Dark) does not use a second set of colors. In dark, one CSS filter
inverts the whole page (`src/app/globals.css`), so **write every screen in the light colors above** and
never add `dark:` classes: the filter would invert them back to light.

What that means for new UI:

- The darkest a surface can get is the dark grey that white becomes. Dark brand colors come out
  light (`darkBlue` turns pale blue, the red delete button pink), and pictures and video lose a little
  contrast. That is expected.
- **A veil that dims the page** is `inset-0` with `bg-black/…`, as in `ui/dialog`. It is the only
  shape the theme recognizes; a veil painted another way lightens the page instead.
- **A surface that must stay dark in both themes**, such as `MediaViewer`, takes `data-theme-keep`.
  It then keeps its own colors, pictures included.
- Shadows are handled: use `shadow-sm` and `shadow-lg` as usual.
- Check a new or changed screen in both themes.

## Text, shape and space

- **Size:** `text-sm` for nearly everything, `text-xs` for dates, sizes and hints, `text-lg` for a
  window's title, `text-2xl` for a page's. Nothing smaller than `text-xs` in new work.
- **Weight:** `font-medium` for labels and names, `font-semibold` for headings.
- **Corners:** `rounded-md` for buttons, inputs and small cards, `rounded-lg` for panels and
  windows, `rounded-full` for pills, avatars and round icon buttons (the picture beside a message is
  `rounded-lg`).
- **Shadow:** `shadow-sm` on a card, `shadow-lg` on what floats. No shadow on flat sections.
- **Space:** Tailwind's steps, mostly 2, 3 and 4. Lines up with its neighbors before anything else.

## Behavior

- Everything clickable has `cursor-pointer`, a hover state and a visible keyboard focus. A button
  with only an icon has an `aria-label`.
- What shows on hover must also be reachable by touch and by keyboard.
- Escape closes the top thing only, not what is behind it.
- A disabled button says why, in a tooltip or beside it, unless it is obvious.
- Empty, loading and failed states are part of the screen: design all three.
- Keep room for what is loading, so that the page does not jump.

## Layers

Dialogs, menus and popovers are at `z-50`. `MediaViewer` is at `z-[1300]` and tooltips at
`z-[9999]`. Do not invent others; a portal placed later is already on top. The dashboard grid has its
own rules: [HowToControlBorderZIndex.md](HowToControlBorderZIndex.md).

A panel opened from the header goes inside `PopoverPortal` (`ui/popover`). On festive days the header
is its own layer (`z-10`), and what stays inside it goes under the sticky parts of a page.

## Release pages

- A release shows its changes with **examples made from code, not screenshots**: big changes first,
  small ones after. Put each example in a `DemoFrame`.
- **Examples are frozen copies.** They live in `src/features/changelog/releases/<version>/demos/` and
  never import the app's live components, so an old release keeps the look of its time. This is the one
  place where copying a component is right; `releases.test.ts` checks it.
- Most examples only move (`useDemoLoop`). Make one clickable only when the click is the point, and
  say so with `hint`.
- A release marked `announce` opens over the app (`ReleaseWindow`), once for each person and only right
  after the app loads. **Never open a window over someone's work by yourself**: a tab that was already
  open gets a message in the corner with a button (`UpdateMessage`).

## Words

Plain and short, in sentence case: "Add files or photos", not "Upload Attachments". A button says
what it does ("Delete file"), not "OK". An error says what happened and what to do next.

## Known exceptions

To be moved over when their screen is next worked on:

- **Own image pop-ups instead of `MediaViewer`:** a quote's Files tab, damage reports, the
  inspection details.
- **Call recordings** (Allô) use the browser's own audio player.
- **`ConfirmDialog`** (roadmap) is a second "Are you sure?". New work uses `ui/alert-dialog`.
- Hex colors, `title` tooltips and `confirm()` in older screens: counted file by file in
  `src/styleGuide.baseline.json`.

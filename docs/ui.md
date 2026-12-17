# UI: Le Dernier Passage

How to build the game's interface (menus, tutorial, HUD, notes cards, end screens), for anyone (human or Claude) working on it. The generic HTML view recipes (add a view, layers, clicks, fonts) are in `readme.md`; this file adds the project's own UI tools and rules. Status as of 16 December 2026.

## Use what exists

There is no separate UI manager: the UI is the boilerplate's HTML view system.

- **`HTMLEngine`** (`engines/htmls/HTMLEngine.ts`) shows and hides views: `HTMLEngine.show(ViewId.X)`, `HTMLEngine.hide(ViewId.X)`.
- **A screen is an HTML view** (`HTMLViewBase`): a `.html`, `.scss` and `.ts` side by side in `views/htmls/<group>/`, declared in `HTMLEngine._declareViews()`.
- **Layers** `UI_1` to `UI_10`: one view per layer, a new view on an occupied layer crossfades with the old one. Views that replace each other share a layer; views shown together use different layers.
- **`GameThreeView`** decides which view goes with which `GameState` (`_STATE_HTML_VIEW_IDS`).
- **Logic goes in models, never in views.** A tutorial page, a hint to show, the cause of a game over: state in a model, which emits an `Action`; the view listens and displays. Controls (the A and X buttons) reach the model through `GameManager`, never through the view.

## Design tokens

All in `styles/abstracts/` and available in every `.scss` that has `@use '<relative path>/styles/abstracts/import.scss' as *;`.

### Colors (`variables.scss`)

| Variable       | Value     | Use                                      |
| -------------- | --------- | ---------------------------------------- |
| `$primary`     | `#eceae4` | text and light elements (off-white)      |
| `$secondary`   | `#313130` | dark backgrounds, dark text on paper     |
| `$tertiary`    | `#dc171f` | red accents (danger, dying hull cell)    |
| `$borderColor` | `#2e2e2e` | default color of the brush stroke border |

The `$hud*` variables are from the earlier HUD and are being replaced by these.

### Sizes from the mockups: `toVw()`

The mockups are **5120 px wide** (`$designWidth`). Never copy their pixel values: wrap them in `toVw()` (`functions.scss`), which turns them into a share of the screen width.

```scss
padding: toVw(80px);
```

### Fonts (`commons/fonts.scss`)

Self-hosted in `public/assets/fonts/` (the arcade machine may be offline): Crimson Text regular, IM Fell English regular and italic. Use the variables `$crimsonTextFontFamily` and `$imFellEnglishFontFamily`, or better, a text mixin.

### Text styles (`mixins.scss`)

One mixin per text style of the mockups, sizes already through `toVw()`:

| Mixin                  | Mockup name | Font                    | Mockup size |
| ---------------------- | ----------- | ----------------------- | ----------- |
| `textPrimary`          | primary     | Crimson Text, centered  | 96          |
| `textPrimaryTitle`     | primary h1  | Crimson Text, centered  | 250         |
| `textPrimaryParagraph` | primary p   | Crimson Text, centered  | 100         |
| `textNotesTitle`       | notes h3    | IM Fell English italic  | 140         |
| `textNotesParagraph`   | notes p     | IM Fell English italic  | 86          |
| `textCta`              | cta         | Crimson Text, uppercase | 100         |

`textGlow` adds the soft halo of the big titles. Secondary text of the tutorial is `$primaryMuted` (`$primary` at 70 %). Two layout mixins are shared by the onboarding screens: `ctaStrip` (the tilted torn-paper strip `images/note-background.svg`, mostly off screen in the bottom right corner, holding `.cta-strip-frame` and its `.cta` lines, with dark-inked `.cta-icon`s, the frame open on its right side) and `tutorialPage` (dark panel, chalk frame, "Joueur" header, labels, the strip). `menuTexture` lays the dusty film texture `images/menu-texture.webp` over a whole view (`::after` at 50 %, on top of the transparency the image already carries); the menu, pitch, setup, tutorial, ready and game over views use it, not the HUD, calibration or repair notes.

```scss
.tutorial-title {
    @include textPrimaryTitle;
    color: $primary;
}
```

### Brush stroke border: `brushBorder()`

The hand-drawn frame of the notes cards and the tutorial, on the four edges of an element. It draws on the element's `::before`, so the element needs a `position` (`relative` or `absolute`) and must not use its own `::before`.

```scss
.note-card {
    position: relative;
    @include brushBorder;
}

.tutorial-frame {
    position: absolute;
    @include brushBorder($primary, toVw(12px));
}
```

Both arguments are optional: `$color` (default `$borderColor`, dark ink for paper; `$primary` for a light chalk frame on dark) and `$thickness` (default `toVw($borderThickness)`, 16 px in the mockups). The stroke comes from `public/assets/images/border-horizontal.svg` and its turned copy `border-vertical.svg`.

## Icons: `IconHTMLComponent`

Small images used in the UI: the arcade buttons and the hull cells. In a view's markup, an `<img>` with `data-icon-id` is filled in by `HTMLViewBase` when the view is created:

```html
<p class="cta"><img data-icon-id="BUTTON_A" class="icon" alt="" /> Pour continuer</p>
```

In code, for an icon created or changed at runtime:

```ts
const cell = IconHTMLComponent.Create(IconId.CELL_FILL);
this._hull.appendChild(cell.htmlElement);
cell.setIconId(IconId.CELL_FILL_DYING);
```

| `IconId`          | File (`public/assets/icons/`) | What                          |
| ----------------- | ----------------------------- | ----------------------------- |
| `BUTTON_A`        | `button-a.svg`                | arcade button A               |
| `BUTTON_X`        | `button-x.svg`                | arcade button X               |
| `CELL_EMPTY`      | `cell-empty.svg`              | hull cell, lost               |
| `CELL_FILL`       | `cell-fill.svg`               | hull cell, full (glow in CSS) |
| `CELL_FILL_DYING` | `cell-fill-dying.svg`         | hull cell, last one, red      |

- An icon is `1em` square: size it with `font-size` (it follows the text around it) or `width` / `height`.
- **Add an icon:** the SVG in `public/assets/icons/` (kebab-case name), its id in `constants/IconId.ts`, one line in `registries/IconRegistry.ts`. An unknown id throws.
- Keep the icons of one family on the same canvas size (the hull cells are 67 × 67), or they will not line up. A drop shadow in the SVG widens its canvas: put it in CSS instead, as `IconHTMLComponent.scss` does for `CELL_FILL`.
- Only icons go through the registry. Other images (backgrounds, the lamp energy bar frame `images/progress-full.svg`, 1002 × 60 like the bar in the mockups) are plain assets in `public/assets/images/`, read with `getAssetUrl()` in SCSS or `AssetUtils.GetPath()` in code.

## Videos: `VideoHTMLComponent`

Short looping animations, such as the controller tutorial drawings. Same pattern as icons, with a `<video>`:

```html
<video data-video-id="CRANK_ROTATION" class="video tutorial-video"></video>
<video data-video-id="JOYSTICK_UP_DOWN" data-video-loop="false" class="video"></video>
```

```ts
const video = VideoHTMLComponent.Create(VideoId.CRANK_TILT, false);
video.play();
video.stop();
video.setIsLooping(true);
video.setVideoId(VideoId.CRANK_ROTATION);
```

| `VideoId`             | File (`public/assets/videos/`) | Shows                               |
| --------------------- | ------------------------------ | ----------------------------------- |
| `JOYSTICK_LEFT_RIGHT` | `joystick-left-right.mp4`      | turning the joystick left and right |
| `JOYSTICK_UP_DOWN`    | `joystick-up-down.mp4`         | turning the joystick up and down    |
| `CRANK_ROTATION`      | `crank-rotation.mp4`           | rotating the crank (manivelle)      |
| `CRANK_TILT`          | `crank-tilt.mp4`               | tilting the controller (gyroscope)  |
| `CUTSCENE_INTRO`      | `cutscene-intro.webm`          | the intro cutscene, with sound      |
| `CUTSCENE_OUTRO`      | `cutscene-outro.webm`          | the outro cutscene, with sound      |

- Videos are muted and inline, and **loop by default**: `data-video-loop="false"`, `Create(id, false)` or `setIsLooping(false)` turn it off. `setIsMuted(false)` plays one with its sound (the cutscenes).
- The cutscenes are WebM (VP9 video, Opus sound), not Ogg: current Chrome no longer plays Theora video. Encoded from the drawn sources with `ffmpeg -i <source> -c:v libvpx-vp9 -crf 28 -b:v 0 -row-mt 1 -cpu-used 1 -c:a libopus -b:a 96k <name>.webm`.
- A view plays its markup videos from the start when it is shown and stops them when it is hidden: hidden videos cost nothing. A video created in code is not tracked: the view that owns it calls `play()` in `init()` and `stop()` in `reset()`.
- The drawings are white on black (MP4 has no transparency). Every `.video` goes through the SVG filter `#luminance-to-alpha` (in `index.html`): brightness becomes opacity, drawn in `$primary`, so the black disappears over anything, the 3D scene included. A WebM with alpha would avoid the filter; a GIF would not help (1-bit transparency, jagged edges, heavier files).
- The drawings do not fill their frames the same way. Size and place a video by its drawing with `videoContentBox($frameWidth, $frameHeight, $contentBox, $contentHeight)`: `$contentBox` is the drawing's box in the frame as fractions (left, top, right, bottom, measured over the whole loop), `$contentHeight` the height the drawing must have in mockup pixels; then set `top` and `left` to where the drawing starts.
- **Add a video:** the MP4 in `public/assets/videos/`, its id in `constants/VideoId.ts`, one line in `registries/VideoRegistry.ts`.

## Onboarding flow

`GameModel` walks `MENU` → `TUTORIAL` → `INTRO` → `CALIBRATION` → `READY` → `SAILING` → `OUTRO`, then back to `MENU` (`REPAIR` is out of the sequence until the final repair is built; only its debug section shows it). `TutorialModel` holds the page (`TutorialPageId`: `PITCH`, `SETUP`, `SCOUT`, `CAPTAIN`, `TOOLS`) and emits `onPageChange`, then `onComplete` after the last page or a skip. `GameManager` turns A (continue) and X (skip) from either gamepad into `TutorialModel.next()` / `skip()`, after `menuInputDelay` on each page, and recalibrates the gyroscope when the tutorial ends. `GameThreeView` shows `MenuHTMLView` for the title, then one view per page (`PitchHTMLView`, `TutorialSetupHTMLView`, `TutorialScoutHTMLView`, `TutorialCaptainHTMLView`, `TutorialToolsHTMLView`), all on `UI_2` so they crossfade. The setup page, before "Joueur I", has no panel or strip: the instructions to place, plug and calibrate the crank, the drawing `images/setup-controller.webp` (red arrows drawn in), and a centred "(A) Tout est prêt à bord ?". The tools page ("Outils de bord") shows the horn sonar charging then ready with the same animated `images/sonar-charging.svg` and `sonar-active.svg` as the HUD reference, and the photos of the arcade machine's side button and the base's red button (`images/tools-sonar-button.png`, `tools-recalibrate-button.png`), their red arrows drawn in.

## Cutscenes

`INTRO` (after the tutorial) and `OUTRO` (on reaching the lighthouse) show `CutsceneHTMLView` on `UI_2`: the video in a tilted photo print (the paper of the notes cards, a dark brush stroke around the picture) over the 3D scene, darkened like the pitch page and with the dusty texture, with the strip "(A) Commencer" or "(A) Rejouer". It reads `GameModel.state` to pick the video and the text. During `INTRO` the scene stays the title one, as in the tutorial (`INTRO` is in `ViewpointModel._LIGHTHOUSE_STATES`, `GameModel._LIGHTHOUSE_LIT_STATES` and the camera's `_ORBIT_STATES`, and `GameManager` keeps running `_updateTitle()`): the lighthouse turns behind the photo until calibration cuts to the boat. During `OUTRO` the scene behind is the boat at the lighthouse. The video plays once with its sound; when it ends, the view calls `GameManager.endCutscene()` (unless a debug section holds the screen): the intro moves on to `CALIBRATION`, the outro starts a new run on the `MENU`. A, after `menuInputDelay`, skips the intro, and on the outro replays at once from `CALIBRATION`, like the game over screen. Meanwhile `AudioManager` sets the `CUTSCENE` snapshot (low-pass at 350 Hz, music and effects down, tunable in Audio › Snapshots); the video's own sound plays outside the game mixer. In `#debug`, the sections "2 · Intro" and "10 · Outro" show them; to test the real win, Shift + P while sailing puts the boat 25 m from the lighthouse, facing it: sail forward to reach it.

`READY` shows `ReadyHTMLView` ("Êtes-vous prêts ?") over the HUD for `readyDuration` (3 s, `GameManager`); nothing moves yet, then `GameManager` moves on to `SAILING`. The title glows out over that duration: the view passes it to its CSS animation as `--ready-duration`.

## In game

`GameThreeView._STATE_HTML_VIEW_IDS` lists the views of each `GameState`; views of the previous state that are not in the new list are hidden. `READY` shows the HUD and `ReadyHTMLView`, `SAILING` the HUD alone, `GAME_OVER` `GameOverHTMLView` alone.

- **HUD** (`HudHTMLView`, `UI_1`): hull, lamp and horn show only while sailing (`is-sailing`), so the ready screen keeps the storm timer alone.
    - **Coque**: one `IconHTMLComponent` per hull point, `CELL_FILL` or `CELL_EMPTY`. When `HullModel.isCritical` (at most `criticalPoints` left, 2 by default) the full cells turn `CELL_FILL_DYING` and the label red.
    - **Tempête**: the time left before the storm wins (`StormModel.remainingTime`, from `timeLimit`, 3 min), `m:ss`. It turns red when `StormModel.isRunningOut` (`warningTime`, 10 s); at 0 `StormModel.onTimeOut` ends the run.
    - **Lampe**: the frame `images/progress-full.svg` is drawn on the bar's `::after`; `.hud-lamp-fill`, a `$primary` rounded rectangle under the frame (drawn on `::after`, so the frame stays on top while the fill blinks), is cut by `clip-path: inset()` from the right by `1 - --charge`, so its rounded corners never stretch. The SVG's drop shadow is a CSS `drop-shadow` on the bar, so it follows the fill. Low charge or overheating turn the fill red and make it blink.
    - **Corne** (bottom right): a sonar drawn as an SVG inline in `HudHTMLView.html` (not an `<img>`, so code and CSS reach its parts), roughened by one shared filter `#hud-horn-grain`. `.hud-horn-arc`, the white outer arc, fills clockwise from the top with `HornModel.readiness` (0 when the horn sounds, 1 after `cooldown`, 30 s), passed as `--readiness` to its `stroke-dashoffset`. While it charges the cone and the centre dot pulse; once `HornModel.isReady` (`is-ready`) the cone sweeps around and a ring pings out from the centre. The standalone `images/sonar-charging.svg` and `images/sonar-active.svg` are the same two states, animated in SMIL, for reference.
- **Game over** (`GameOverHTMLView`, `UI_2`): header, title and paragraph come from `GameOverTextRegistry`, a table of texts by `GameOverTextId`. `GameModel` draws one at random when the run is lost (never the same twice in a row) and exposes it as `gameOverTextId`. **Add a text:** its id in `constants/GameOverTextId.ts`, its entry in `registries/GameOverTextRegistry.ts`, the id in `GameModel._GAME_OVER_TEXT_IDS`. A (either gamepad, after `menuInputDelay`) replays a new map from `READY`; without input the game goes back to the title after `gameOverDuration` (30 s).

## Notes cards

A torn grey paper note ("– Notes retrouvées à bord"), partly off the top right corner of the screen, that glides in from that corner and settles without overshooting, sways gently, then glides back out. Two exist: the calibration screen (`CalibrationHTMLView`, "Calibrez la lentille") and the lamp overload in the HUD ("Trop de lumière…", shown while `LampModel.isOverloaded`). Like the calibration note, its text turns into a pulsing "Recalibrage de la lentille… Ne bougez plus la manette." while the lentille recalibrates (`is-calibrating`), and keeps it while the note leaves.

- Markup: a `.notes-card` holding `.notes-card-paper`, `.notes-card-frame`, `.notes-card-title`, `.notes-card-text`, `.notes-card-photo` and `.notes-card-signature`.
- Style: `@include notesCard` on the card (layout, paper `$notesPaper`, frame, texts, off screen by default), `notesCardShown` for the shown state, `notesCardHidden` for the way out (`$notesCardTransition`). The glide animates `translate` and `rotate` separately (the turn lasts a little longer than the slide, with no overshoot) and the sway animates `transform`, which adds to them without a jump. The keyframes are in `styles/commons/notes.scss`.
- The way out needs its own state: in a view that only toggles the card (the HUD), switch between `is-shown` and `is-hidden`, never back to no class. A card that leaves with its view (calibration) keys off the view's `show` class and delays the view's fade by `$notesCardTransition`, so the card is out before the view goes.
- The drawing is `images/calibrate.svg` (the base and its red button circled, already inked in `$secondary` and red for the paper), shown in both notes. The overload note has one text for every device; the calibration note keeps a sentence per device.

## Screens in the mockups

Where each screen of the mockups goes, as decided for the UI work. All of them exist.

| Screen                                 | Layer         | Built with                                                                  |
| -------------------------------------- | ------------- | --------------------------------------------------------------------------- |
| HUD (Coque, Tempête, Lampe, Corne)     | `UI_1`        | hull cell icons, `textPrimary`, lamp bar frame, inline sonar SVG            |
| Title, pitch, tutorial                 | `UI_2`        | `textPrimaryTitle`, `textPrimaryParagraph`, videos, `brushBorder($primary)` |
| "Êtes-vous prêts ?", game over         | `UI_2`        | `textPrimaryTitle`, `textPrimaryParagraph`, `textCta` + `BUTTON_A`          |
| Notes card ("Notes retrouvées à bord") | in its screen | `notesCard`, `notesCardShown`, `notesCardHidden`                            |
| "(A) pour continuer" strip             | in its screen | `textCta`, `BUTTON_A` / `BUTTON_X`                                          |

The HUD stays under "Êtes-vous prêts ?" (its storm timer shows) but not under the game over screen.

## Rules

- Follow `AGENTS.md` for every view: markup in `.html` with a single `html-view` root, data with `textContent` (never `innerHTML`), ids as `as const` objects, failures that throw.
- Colors, fonts and sizes come from the tokens above. Add a token when the mockups introduce a new one, rather than a literal in a view.
- Performance: the game runs on small machines. Avoid `backdrop-filter` over the full screen (blur the 3D in the render pipeline instead), large animated shadows and videos left playing in hidden views.
- Check a screen in the browser at 1920 × 1080 with `npm run dev`, then `npm run verify` and `npm run build`.

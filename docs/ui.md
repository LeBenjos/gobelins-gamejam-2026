# UI: Le Dernier Passage

How to build the game's interface (menus, tutorial, HUD, notes cards, end screens), for anyone (human or Claude) working on it. The generic HTML view recipes (add a view, layers, clicks, fonts) are in `readme.md`; this file adds the project's own UI tools and rules. Status as of 17 December 2026.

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

`textGlow` adds the soft halo of the big titles. Secondary text of the tutorial is `$primaryMuted` (`$primary` at 70 %). Two layout mixins are shared by the onboarding screens: `ctaStrip` (the tilted strip mostly off screen in the bottom right corner: logbook pages torn out, `.cta-strip-page` on `images/note-background.svg`, stacked in the same place and as large as the largest, each holding `.cta-strip-frame` and its `.cta` lines, with dark-inked `.cta-icon`s, the frame open on its right side) and `tutorialPage` ("Joueur" header, labels; the dark panel, chalk frame and strip belong to `TutorialBoardHTMLView`). `menuTexture` lays the dusty film texture `images/menu-texture.webp` over a whole view (`::after` at 50 %, on top of the transparency the image already carries); the menu, pitch, setup, tutorial and game over views use it, not the HUD, calibration or repair notes.

**Appearing texts:** `reveal($step)` makes a text come out of a lifting fog, in place (blurred, washed-out and milky, then sharp: `reveal-in` in `commons/reveal.scss`, no movement), `$step × $revealStagger` (0.15 s) after its view is shown, over `$revealDuration` (1.8 s). Steps give the reading order of a screen: header 1, title 2, subtitle 3, labels 4. The strip's `.cta` lines have none: their ink comes with the page they are written on. Put it on the element itself, not under `.show`: views are in the DOM only while shown, so it replays at each show and does not jump when the view leaves before the end. The menu logo is not an HTML element: it is `LogoThreeActor`, a quad of the menu scene drawn at `distance` (20) in front of the camera, so the lighthouse mist and the rain pass over it and the lightning lights it. Its texture is `images/logo.webp` (`AssetId.THREE_TEXTURE_LOGO`). It condenses out of the fog when the game enters `MENU`, after `revealDelay` (1.1 s, once the loader has faded out) and over `revealDuration` (4.5 s): the fog's own drifting noise (`NoisyFogThreeShader.getNoiseNode`) first gathers a grey, blurred, warped cloud in its shape, then the letters sharpen and whiten; a few wisps keep drifting over it (`veil`). Leaving the menu, it melts back into the fog over `vanishDuration` (0.8 s). Tune it in the debug panel, section Menu, folder Logo (`replay` plays it again). `MenuHTMLView` keeps only the "Commencer" call to action, timed after the logo (`$ctaDelay`).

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

Small images used in the UI: the arcade buttons, the keys and gamepad buttons of the other setups, and the hull cells. In a view's markup, an `<img>` with `data-icon-id` is filled in by `HTMLViewBase` when the view is created:

```html
<p class="cta"><img data-icon-id="BUTTON_A" class="icon" alt="" /> Continuer</p>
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
| `CONTROLLER`      | `controller.svg`              | the crank controller          |
| `GAMEPAD_B`       | `gamepad-b.svg`               | gamepad button B              |
| `GAMEPAD_LS`      | `gamepad-ls.svg`              | gamepad left stick            |
| `GAMEPAD_RS`      | `gamepad-rs.svg`              | gamepad right stick           |
| `GAMEPAD_RT`      | `gamepad-rt.svg`              | gamepad right trigger         |
| `KEY_A` … `KEY_Z` | `key-a.svg` … `key-z.svg`     | keyboard keys (AZERTY labels) |
| `KEY_ENTER`       | `key-enter.svg`               | keyboard Enter key            |
| `KEY_SPACE`       | `key-space.svg`               | keyboard space bar            |
| `MOUSE`           | `mouse.svg`                   | mouse                         |
| `MOUSE_LEFT`      | `mouse-left.svg`              | mouse, left button pressed    |

- An icon is `1em` square: size it with `font-size` (it follows the text around it) or `width` / `height`.
- **Add an icon:** the SVG in `public/assets/icons/` (kebab-case name), its id in `constants/IconId.ts`, one line in `registries/IconRegistry.ts`. An unknown id throws.
- Keep the icons of one family on the same canvas size (the hull cells are 67 × 67), or they will not line up. A drop shadow in the SVG widens its canvas: put it in CSS instead, as `IconHTMLComponent.scss` does for `CELL_FILL`.
- The keys and gamepad buttons follow `BUTTON_A` and `BUTTON_X`: a solid shape in `$primary` (a circle for a button, a rounded square for a key, a ring for a stick) with a lowercase letter cut out, in the Axis lettering: `a`, `x` and `s` are the machine's own letters (`input-*.svg` in the `gobelins-axis/axis-tools` repository, which also has `i` and a home button), and the others are drawn on the same 63 px grid with the same blocks (half circles meeting in points, thin slits). The keyboard's `a` is the machine's `a` in a key, and its `e` is drawn to match it (a disc cut from its centre out to the right by a slot with a round end, the mirror of the `a`'s slit, with no square corner). The gamepad's A is `BUTTON_A` itself. The letters are paths, not a font.
- Only icons go through the registry. Other images (backgrounds, the lamp energy bar frame `images/progress-full.svg`, 1002 × 60 like the bar in the mockups) are plain assets in `public/assets/images/`, read with `getAssetUrl()` in SCSS or `AssetUtils.GetPath()` in code.

## Input setups

The screens show the controls of the setup in use (`GyroDynamoManager.device`, an `InputDevice`): `CONTROLLER` (the machine with the gyro-dynamo controller), `MACHINE` (the machine alone, one or two players), `KEYBOARD` (keyboard and mouse) and `GAMEPAD` (one USB gamepad); on a computer it follows the last device touched. `HTMLEngine` writes it on the views' container as `data-device`, and only when it changes. In `#debug`, `forcedDevice` (Gyro Dynamo folder) shows another setup's screens and flow from the dev computer; it stays in the URL (`?device=machine`), so it survives a reload.

- **Text or drawing for some setups only:** give the element `data-devices` with the setups it is for, separated by spaces; it is hidden for the others (`styles/commons/devices.scss`). Write one element per variant, side by side.

```html
<span data-devices="CONTROLLER">Appuyez sur le bouton rouge du socle.</span>
<span data-devices="KEYBOARD">Appuyez sur E.</span>
<video data-video-id="CRANK_TILT" data-devices="CONTROLLER" class="video"></video>
<img data-icon-id="MOUSE" data-devices="KEYBOARD" class="icon" alt="" />
```

- **A button that differs by setup:** a `<span>` with `data-control-id` is filled in by `HTMLViewBase` with one icon per setup, from `ControlRegistry`. Size it like an icon, with the view's class.

```html
<p class="cta"><span data-control-id="CONTINUE" class="control cta-icon"></span>Continuer</p>
```

| `ControlId` | Machine (both) | Keyboard    | Gamepad     |
| ----------- | -------------- | ----------- | ----------- |
| `CONTINUE`  | `BUTTON_A`     | `KEY_ENTER` | `BUTTON_A`  |
| `SKIP`      | `BUTTON_X`     | `KEY_SPACE` | `GAMEPAD_B` |

- **Add a control:** its id in `constants/ControlId.ts`, its icon for each setup in `registries/ControlRegistry.ts`.
- The keyboard is labelled in AZERTY (`W` is the key at Z's place in QWERTY); Enter continues, like `W`, the gamepad like an Xbox one (A, B, RT).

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

## Loading screen

The loading screen is in `index.html`, so it shows before the scripts arrive, styled by `LoaderHTMLView.scss`: the red glow of the failed lighthouse pulsing at the top, the grain (`menuTexture`), the logo coming out of the fog, and the crank turning (`videos/crank-rotation.mp4`, played straight from the markup through `#luminance-to-alpha`) inside a pencil circle that fills clockwise with `--loading-progress` (an SVG path with `pathLength="1"` and the `#loading-pencil` filter: a slight wobble and paper grain). Under it, the story in four lines (`.loading-line[data-step]`, IM Fell English italic), one per quarter of the progress but each held at least 1.8 s, and the percentage. `LoaderHTMLView` plays the crank while the screen shows and pauses it once hidden.

## Onboarding flow

`GameModel` walks `MENU` → `TUTORIAL` → `INTRO` → `CALIBRATION` → `SAILING` → `ARRIVAL` → `OUTRO` → `REPAIR`. `TutorialModel` holds the page (`TutorialPageId`: `PITCH`, `SETUP`, `SCOUT`, `CAPTAIN`, `TOOLS`) and emits `onPageChange`, then `onComplete` after the last page or a skip. Each setup has its own order of pages (`_SEQUENCES`) and `next(device)` shows the first page of it not shown yet, so a setup that changes mid-tutorial never goes back: the controller has them all, `CAPTAIN` (Joueur I) before `SCOUT` (Joueur II); a computer (the keyboard or a gamepad) has no `CAPTAIN`, since its setup page already shows the boat's controls; the machine alone has no `SETUP`, with nothing to install (its text there only shows if the controller is unplugged while the page is open), and shows `CAPTAIN` (Poste I) before `SCOUT` (Poste II) too. `GameManager` turns A (continue) and X (skip) from either gamepad into `TutorialModel.next()` / `skip()` (off the machine, W skips too: it is Space on the keyboard), after `menuInputDelay` on each page, and recalibrates the gyroscope when the tutorial ends. `GameThreeView` shows `MenuHTMLView` for the title, then one view per page (`PitchHTMLView`, `TutorialSetupHTMLView`, `TutorialScoutHTMLView`, `TutorialCaptainHTMLView`, `TutorialToolsHTMLView`), all on `UI_3` so they crossfade, holding only what changes from a page to the next. Under them, on `UI_2`, `TutorialBoardHTMLView` stays shown through the whole tutorial: the pitch and setup shade, the dark panel and chalk frame, and the strip. It follows `TutorialModel.page` (`data-page` on its root) and each of its parts lists the pages it appears on (`data-pages`), so only what differs changes. The strip is made of logbook pages torn out: a page slides in from the bottom right corner and settles, as the calibration notes do, second in a screen's reading order (after `$pageDelay`, the reveal's step 2, over 0.7 s), and sways like them (`notes-card-sway`); the strip slides back into the corner while the machine's setup page shows no strip and when the tutorial ends. A page holds one set of lines ("Continuer" and "Passer le tutoriel" up to the captain page, "Continuer" alone on the tools page, the last one in every setup): only when the lines change is the previous page pulled back into the corner, quickly, before the next one is laid the same way. The setup page, before the captain's page, has no panel or strip: the instructions to place and plug the crank and to line its nuts up with each other, square to the machine (pressing the red button comes later, on the calibration screen), the drawing `images/setup-controller.webp` (plugging the crank into the machine, then its nuts lined up toward it, red arrows drawn in), and a centred "(A) Tout est prêt à bord ?". The tools page ("Outils de bord") shows the horn sonar charging then ready with the same animated `images/sonar-charging.svg` and `sonar-active.svg` as the HUD reference, and the photos of the arcade machine's side button and the base's red button (`images/tools-sonar-button.png`, `tools-recalibrate-button.png`), their red arrows drawn in. Each tool reads left to right on one line with its text below, the two columns mirrored around the lighthouse: charging ⤻ ready → the horn's button (the side button photo's red arrow takes the place of the drawn one), then the recalibrate button. The scout page shows aiming on the left and recharging on the right, split by a drawn slash (`images/slash.svg`: the shaft of `arrow-updown.svg`, tilted, so it shares the arrows' brush).

## Cutscenes

`INTRO` (after the tutorial) and `OUTRO` (once the boat reaches the lighthouse, after the arrival) show `CutsceneHTMLView` on `UI_2`: the video in a tilted photo print (the paper of the notes cards, a dark brush stroke around the picture) over the 3D scene, darkened like the pitch page and with the dusty texture, with the tutorial's strip, a logbook page torn out sliding in from the bottom right corner, "(A) Continuer" for both. It reads `GameModel.state` to pick the video. During `INTRO` the scene stays the title one, as in the tutorial (`INTRO` is in `ViewpointModel._LIGHTHOUSE_STATES`, `GameModel._LIGHTHOUSE_LIT_STATES` and the camera's `_ORBIT_STATES`, and `GameManager` keeps running `_updateTitle()`): the lighthouse turns behind the photo until calibration cuts to the boat. During `OUTRO` the scene behind is the boat at the lighthouse. The video plays once with its sound; when it ends, the view calls `GameManager.endCutscene()` (unless a debug section holds the screen): the intro moves on to `CALIBRATION`, the outro to the end screen (`REPAIR`). A, after `menuInputDelay`, skips either (`GameModel.endCutscene()`). Meanwhile `AudioManager` sets the `CUTSCENE` snapshot (low-pass at 350 Hz, music and effects down, tunable in Audio › Snapshots); the video's own sound plays outside the game mixer. In `#debug`, the sections "2 · Intro" and "11 · Outro" show them; to test the real win, Shift + P while sailing puts the boat where `?start=lighthouse` does, before the arrival radius, facing the lighthouse: sail forward to reach it.

Each page follows the setup in use (see Input setups). With the controller, the pages are as above and the captain page names the joystick of each move. On the machine alone, one player or two play, one per station (poste): the setup page is skipped (if the controller is unplugged while it is open, it asks to plug the crank back to hold the lamp in hand and says that without it one or two play on the two stations), the scout page reads "Poste II", "“Éclairer le chemin”", "Révélez les dangers sans épuiser la lampe" and the captain page "Poste I", "“Diriger le bateau”", "Gagnez le phare avant la tempête", and the pitch "“Deux postes. Un seul destin”" ("Seul ou à deux…"): no text names a role, counts the players or speaks of hands; the overline names the station (its joystick), the title the action and the subtitle the goal. On a computer the same pages read "Main droite" and "Main gauche" and the pitch "“Un marin. Deux mains”", since one player plays alone. On the machine alone, the scout's crank and tilt become button A and joystick 2, and the horn's side button becomes button A of joystick 1. On a computer, where one player plays alone, the setup page takes the look of the other tutorial pages (panel, frame, "Main gauche", "“Diriger le bateau”", "Gagnez le phare avant la tempête", and the strip with continue and skip) and shows the boat's controls laid out as on the captain page (Z S or the left stick to speed up and slow down on the left, Q D or the left stick to turn on the right, shared through the `tutorialLayout` and `tutorialCaptainControls` mixins) instead of the crank, and the videos and photos that do not apply give way to the key or button icon in the same place: mouse and left click, gamepad right stick and RT, Z S and Q D or the left stick, A (the key, or the gamepad's button) for the horn, E or the right stick (or the machine's X) to recalibrate.

## In game

`GameThreeView._STATE_HTML_VIEW_IDS` lists the views of each `GameState`; views of the previous state that are not in the new list are hidden. `SAILING` shows the HUD, `ARRIVAL` nothing (the players have no control any more), `GAME_OVER` `GameOverHTMLView` alone.

- **HUD** (`HudHTMLView`, `UI_1`): hull, lamp and horn show only while sailing (`is-sailing`).
    - **Coque**: one `IconHTMLComponent` per hull point, `CELL_FILL` or `CELL_EMPTY`. When `HullModel.isCritical` (at most `criticalPoints` left, 2 by default) the full cells turn `CELL_FILL_DYING` and the label red. On `HullModel.onHit` the lost cell breaks off: a copy of it (`.hud-hull-shard`, one per cell, laid over it) flashes, pops, then falls, tilts and fades while the empty frame springs back; the remaining cells flinch in a wave from the impact and the whole gauge shakes.
    - **Tempête**: the time left before the storm wins (`StormModel.remainingTime`, from `timeLimit`, 7 min), `m:ss`. It turns red when `StormModel.isRunningOut` (`warningTime`, 10 s); at 0 `StormModel.onTimeOut` ends the run.
    - **Lampe**: the frame `images/progress-full.svg` is drawn on the bar's `::after`; `.hud-lamp-fill`, a `$primary` rounded rectangle under the frame (drawn on `::after`, so the frame stays on top while the fill blinks), is cut by `clip-path: inset()` from the right by `1 - --charge`, so its rounded corners never stretch. The SVG's drop shadow is a CSS `drop-shadow` on the bar, so it follows the fill. Low charge or overheating turn the fill red and make it blink.
    - **Corne** (bottom right): a sonar drawn as an SVG inline in `HudHTMLView.html` (not an `<img>`, so code and CSS reach its parts), roughened by one shared filter `#hud-horn-grain`. `.hud-horn-arc`, the white outer arc, fills clockwise from the top with `HornModel.readiness` (0 when the horn sounds, 1 after `cooldown`, 30 s), passed as `--readiness` to its `stroke-dashoffset`. While it charges the cone and the centre dot pulse; once `HornModel.isReady` (`is-ready`) the cone sweeps around and a ring pings out from the centre. When the horn sounds, the sonar runs down instead of cutting: the cone finishes its turn from where it was (the view reads it as `--cone-turn`) and settles at the top while dimming, the dot dims with it, one last ring blasts out past the arc, and the arc unwinds back to the top; the charging pulse then takes over from the dimmed opacity. The standalone `images/sonar-charging.svg` and `images/sonar-active.svg` are the same two states, animated in SMIL, for reference.
- **Game over** (`GameOverHTMLView`, `UI_2`): header, title and paragraph come from `GameOverTextRegistry`, a table of texts by `GameOverTextId`. `GameModel` draws one at random when the run is lost (never the same twice in a row) and exposes it as `gameOverTextId`. **Add a text:** its id in `constants/GameOverTextId.ts`, its entry in `registries/GameOverTextRegistry.ts`, the id in `GameModel._GAME_OVER_TEXT_IDS`. A (either gamepad, after `menuInputDelay`) replays a new map from the calibration; without input the game goes back to the title after `gameOverDuration` (30 s).
- **End screen** (`RepairHTMLView`, `UI_2`), on reaching the lighthouse: after `repairDelay` (3.5 s, while the camera pulls back), the shade and the grain (`menuTexture`), "Traversée accomplie" at the top, the lantern under it (`arrivalLanternAngle`), "“Le phare veille à nouveau”" and "Ensemble, vous avez défié la tempête." below, then a sheet of paper, tilted, slides up over the bottom half of the screen and runs off its edges. On it, a table drawn in ink (`border-*.svg` masks): the crossing time (`TimeUtils.FormatClock(GameModel.elapsedTime)`), the hull (`HullModel.points` / `maxPoints`), "(A) Rejouer", and the record cell; on the right, the leaderboard, 8 ruled lines: rank, name, the `CONTROLLER` icon for a run played with the crank, time. The run's line is red; past the 8th place it takes the last line with its real rank. Only on the machine, with or without the controller (`data-devices="CONTROLLER MACHINE"`): on a computer there is no leaderboard nor question: the sheet narrows to the table, in the middle of the screen, and "Rejouer" and "Menu" share its bottom row. Sizes follow the Figma reference on a 16:9 screen; a wider window cuts the bottom row.
    - **Recording**: `RecordModel` walks `RecordStep`: `ASKING` ("Inscrire votre record ?", (A) Oui / (X) Non), `NAMING`, `SAVING`, then `SAVED`, `FAILED` or `SKIPPED` (also the computer's only step). The view follows it with `data-record-step` on its root. On Oui, `GameManager` opens the machine's virtual keyboard on the next frame (opened in the press, the same press would type in it) and the name typed shows on a grey note just above it; names hold 6 characters at most (`RecordModel._NAME_MAX_LENGTH`, passed to the keyboard's `maxLength`, so it refuses a 7th); Valider with a name posts the score, with no name it counts as Non. `LeaderboardManager` holds the machine's leaderboard (`Axis.createLeaderboard`) and its virtual keyboard; a score's `value` is minus the seconds, so the fastest is first, and `hasController` rides along as an extra key.
    - **Rejouer** (A) and **Menu** (X, Space on the keyboard, B on a gamepad) show once the recording is over, and work `menuInputDelay` later: Rejouer replays a new map from the calibration, as after a game over; Menu goes back to the title, where the lighthouse stays white until the next run. They sit one above the other in their cell, side by side on a computer. Nothing happens before `repairInputDelay` (5.5 s), and the screen waits for the players without going back to the title by itself.

## Notes cards

A torn grey paper note ("– Notes retrouvées à bord"), partly off the top right corner of the screen, that glides in from that corner and settles without overshooting, sways gently, then glides back out. Two exist: the calibration screen (`CalibrationHTMLView`, "Calibrez la lentille") and the lamp overload in the HUD ("Trop de lumière…", shown while `LampModel.isOverloaded`). Like the calibration note, its text turns into a pulsing "Recalibrage de la lentille…" while the lentille recalibrates (`is-calibrating`), followed by "Ne bougez plus la manivelle." with the controller only (the crank is "la manivelle" in every text, as on the setup page), and keeps it while the note leaves.

- Markup: a `.notes-card` holding `.notes-card-paper`, `.notes-card-frame`, `.notes-card-title`, `.notes-card-text`, `.notes-card-photo` and `.notes-card-signature`.
- Style: `@include notesCard` on the card (layout, paper `$notesPaper`, frame, texts, off screen by default), `notesCardShown` for the shown state, `notesCardHidden` for the way out (`$notesCardTransition`). The glide animates `translate` and `rotate` separately (the turn lasts a little longer than the slide, with no overshoot) and the sway animates `transform`, which adds to them without a jump. The keyframes are in `styles/commons/notes.scss`.
- The way out needs its own state: in a view that only toggles the card (the HUD), switch between `is-shown` and `is-hidden`, never back to no class. A card that leaves with its view (calibration) keys off the view's `show` class and delays the view's fade by `$notesCardTransition`, so the card is out before the view goes.
- The drawing is `images/calibrate.svg` (the base and its red button circled, already inked in `$secondary` and red for the paper), shown in both notes with the controller only. Without it, the key or button that recalibrates takes its place (`.notes-card-icon`: E, the right stick or X, inked in `$secondary` with a brightness filter), right-aligned above the signature, since a player alone has never seen the base. Both notes keep a sentence per setup (`data-devices`).

## Screens in the mockups

Where each screen of the mockups goes, as decided for the UI work. All of them exist.

| Screen                                 | Layer         | Built with                                                                  |
| -------------------------------------- | ------------- | --------------------------------------------------------------------------- |
| HUD (Coque, Tempête, Lampe, Corne)     | `UI_1`        | hull cell icons, `textPrimary`, lamp bar frame, inline sonar SVG            |
| Title, pitch, tutorial                 | `UI_2`        | `textPrimaryTitle`, `textPrimaryParagraph`, videos, `brushBorder($primary)` |
| Game over                              | `UI_2`        | `textPrimaryTitle`, `textPrimaryParagraph`, `textCta` + `CONTINUE`          |
| End screen and leaderboard             | `UI_2`        | `textPrimaryTitle`, `textPrimary`, `textCta`, ink lines, `CONTROLLER` icon  |
| Notes card ("Notes retrouvées à bord") | in its screen | `notesCard`, `notesCardShown`, `notesCardHidden`                            |
| "(A) pour continuer" strip             | in its screen | `textCta`, `CONTINUE` / `SKIP` controls                                     |

The HUD does not stay under the game over screen.

## Rules

- Follow `AGENTS.md` for every view: markup in `.html` with a single `html-view` root, data with `textContent` (never `innerHTML`), ids as `as const` objects, failures that throw.
- Colors, fonts and sizes come from the tokens above. Add a token when the mockups introduce a new one, rather than a literal in a view.
- Performance: the game runs on small machines. Avoid `backdrop-filter` over the full screen (blur the 3D in the render pipeline instead), large animated shadows and videos left playing in hidden views.
- Check a screen in the browser at 1920 × 1080 with `npm run dev`, then `npm run verify` and `npm run build`.

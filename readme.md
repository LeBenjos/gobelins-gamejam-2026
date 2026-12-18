# 🎨 Three.js Experience Boilerplate

Three.js + Vite + TypeScript boilerplate for web experiences: a 3D scene, worlds you switch between behind a loader, HTML views on layers, and a debug panel.

## 🚀 Quick start

```bash
npm i
npm run dev
```

Open the printed URL, and add `#debug` to it for the debug panel.

### Scripts

| Script                 | When to use it                                                    |
| ---------------------- | ----------------------------------------------------------------- |
| `npm run dev`          | While working: dev server with hot reload.                        |
| `npm run build`        | To deploy: type-checks, then builds to `dist/`.                   |
| `npm run preview`      | To check the built site locally before deploying.                 |
| `npm run typecheck`    | Types only, faster than a build.                                  |
| `npm run lint`         | ESLint, zero warnings allowed.                                    |
| `npm run lint:fix`     | ESLint with automatic fixes.                                      |
| `npm run format`       | Prettier on every file.                                           |
| `npm run format:check` | Prettier, without writing.                                        |
| `npm run verify`       | Before a commit: typecheck, lint and format check in one command. |

## 🧭 How it works

### Startup

1. `index.html` shows the loading screen right away, then loads `src/main.ts`.
2. `main.ts` calls `Experience.init()`.
3. `InitCommand.load()` loads what the init needs (the debug libraries when `#debug` is on).
4. `InitCommand.init()` runs its steps in order: utils, registries, models, managers, libs, shared assets, three shared assets, engines.
5. The entry views start together: the HTML ones (`HTMLEngine._ENTRY_VIEW_IDS`) and the first world (`ThreeEngine._ENTRY_VIEW_ID`), behind the loader.

### The pieces

- **Engines**: one per technology. `HTMLEngine` shows HTML views on layers; `ThreeEngine` holds two three apps, `LoaderThreeApp` (the loader's canvas) and `MainThreeApp` (the experience).
- **Apps** (`engines/threes/apps/`): an app owns a scene, its cameras, a renderer and its worlds, and switches worlds behind the loader.
- **Worlds** (`views/threes/worlds/`): a three view, the content of one world. It generates its actors the first time it is shown.
- **Actors** (`ThreeActorBase`): what is in the scene. An actor creates its content, combines behaviors, has its debug folder and frees what it created.
- **Behaviors** (`ThreeBehaviorBase`): something an actor does, reusable by any actor, on a target given by its actor (rotate, animate, react to a click or a key…). It can be turned off (`isEnabled`), which stops its `update()`.
- **Models** (`models/`): logic and state with no rendering. A model knows no manager and no view: it reads the models it depends on, in one direction only, and emits `Action`s; actors and HTML views listen.
- **Registries** (`registries/`): reference data looked up by id (products, places, texts from a JSON or a CMS).
- **HTML views** (`views/htmls/`): a `.html`, a `.scss` and a `.ts` side by side, shown on a layer.
- **Managers** (`managers/`): singletons for the ticker, the DOM (keyboard, pointer, resize), assets, raycasting, loading and debug. `GameManager` runs the game: it reads the controls and updates the game models in order, each frame, before the worlds render.

### Folders

```
src/experiences/
├── commands/      InitCommand: the startup steps
├── engines/       HTMLEngine, ThreeEngine and the three apps
├── views/
│   ├── htmls/     HTML views (loader, world examples)
│   └── threes/    worlds, the loader view, and their actors
├── behaviors/     behaviors
├── models/        models (logic and state)
├── registries/    registries (reference data)
├── cameras/       camera controllers
├── renderers/     WebGPU renderers (WebGL 2 fallback)
├── pipelines/     post-processing render pipelines (TSL)
├── materials/     custom materials
├── shaders/       shared TSL functions
├── managers/      singleton managers
├── tools/         small helpers with their own state (Rng: seeded random numbers)
├── utils/         stateless helpers (AngleUtils)
├── constants/     ids (AssetId, ViewId, CameraId, Object3DId, AnimationId…)
├── types/         global declarations
└── styles/        global styles
```

## 📏 Rules to know

- **Singletons**: a singleton's constructor never reads another singleton. Anything that depends on one goes in `init()`, which `InitCommand` calls in order, so the order of `import`s never matters.
- **Lifecycle**: worlds, actors, behaviors and HTML views are shown and left many times: their `init()` starts with `reset()`, and `reset()` undoes what `init()` did. Apps, engines and managers are initialized once and have no `reset()`. `dispose()` only frees GPU memory (geometries, materials, textures the class created), never a cached asset.
- **Leaving a world**: its view is reset and the GPU memory its actors created is freed, but it stays cached; coming back re-uploads it, without reloading the assets. Cached assets (glTF, textures) stay on the GPU.
- **Construction**: a constructor reads as a list of steps, `this._x = this._generateX();`. Each `_generateX()` creates its object, attaches it and returns it.
- **Callbacks**: listeners are added in `_addCallbacks()`, which starts with `_removeCallbacks()`, and removed in `_removeCallbacks()`.
- **Failures**: an error stops visibly with a clear message; it is fixed in dev, not caught.

## 🍳 Recipes

### Content

#### Replace the template content

Everything named `Template*` is an example to replace or delete:

- the loader's visual: `TemplateLoaderThreeActor` with `LoaderThreeMaterial`, and the HTML loading screen (`index.html`, `LoaderHTMLView.scss`);
- the assets `public/assets/*/template.*`: only `template.hdr` is still declared (`AssetId.THREE_HDR_TEMPLATE`, in `InputsThreeView.declareAssets()`), the others are files left to reuse or delete;
- the input test world `InputsThreeView` (cube, floor, `AxisInputThreeBehavior`) and its HTML view `InputsHTMLView`;
- the favicon, in `public/assets/icons/`.

#### Add a world

1. Add its id to `ThreeViewId` in `constants/ViewId.ts`.
2. Create the view in `views/threes/worlds/`:

    ```ts
    export default class ForestThreeView extends ThreeViewBase {
        constructor(scene: Scene) {
            super(ViewId.THREE_FOREST, scene);
        }

        protected override _generateActors(): ThreeActorBase[] {
            const actors = [new EnvironmentThreeActor(this._scene), new TreeThreeActor()];
            for (const actor of actors) this.add(actor);
            return actors;
        }
    }
    ```

3. Declare it in `MainThreeApp._declareViews()`: `this._viewBuilder.set(ViewId.THREE_FOREST, ForestThreeView);`.
4. Switch to it with `MainThreeApp.setCurrentView(ViewId.THREE_FOREST)`. The loader shows, the world's assets load, then the loader hides. A call during a transition is ignored. To start on it, set `ThreeEngine._ENTRY_VIEW_ID`.

#### Add an actor

```ts
export default class TreeThreeActor extends ThreeActorBase {
    private readonly _geometry: ConeGeometry;
    private readonly _material: MeshStandardMaterial;
    private readonly _mesh: Mesh;

    constructor() {
        super();
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private _generateGeometry(): ConeGeometry {
        return new ConeGeometry();
    }

    private _generateMaterial(): MeshStandardMaterial {
        return new MeshStandardMaterial();
    }

    private _generateMesh(): Mesh {
        const mesh = new Mesh(this._geometry, this._material);
        this.add(mesh);
        return mesh;
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        super.dispose();
    }
}
```

An actor frees only what it created. Its debug goes in `setupDebug(folder)`: it creates its own folder and passes it to `super.setupDebug()`, which hands it to its behaviors.

#### Add a behavior

Where does code go?

- It exists without anything displayed: a **Model**.
- It is something an actor does that may be reused, tuned or switched off (a movement, an animation, a reaction to a click or a key): a **Behavior**.
- Otherwise: the **Actor**.

```ts
export default class FloatThreeBehavior extends ThreeBehaviorBase {
    private _elapsedTime = 0;

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._elapsedTime = 0;
        this._target.position.y = 0;
    }

    public override update(dt: number): void {
        this._elapsedTime += dt;
        this._target.position.y = Math.sin(this._elapsedTime);
    }
}
```

Add it in the actor's constructor: `this._floatBehavior = this._addBehavior(new FloatThreeBehavior(this._mesh));`. Adding it in `init()` would add it again each time the world is shown. A behavior's `reset()` may run several times in a row, so it must be safe to call again.

#### Use an object from Blender

The name of a Blender object becomes the name of its node. Declare it in `constants/Object3DId.ts`, then, in an actor extending `ThreeGltfActorBase`:

```ts
const statue = this._getObjectByName(Object3DId.STATUE, Mesh);
```

The method checks the type and returns it typed. Watch out: an object with **one** material arrives as a `Mesh`, an object with **several** as a `Group` holding one `Mesh` per material (`Rock`, `Rock_1`…), and an Empty as an `Object3D`. Adding a material in Blender changes the type, and the error says so: "is a Group, not a Mesh". three also removes `.`, `:`, `/`, `[` and `]` from names and turns spaces into `_`: the bone `upper_arm.L` is `upper_armL`.

The actor's `_gltfObject` is a clone: its objects belong to it, but its geometries and materials are shared with the cache. To change a material, clone it first and dispose the clone in `dispose()`.

#### Play animations

Declare the clip names in `constants/AnimationId.ts`. Add the behavior in the actor's constructor, and play in `init()`, after `super.init()`:

```ts
this._animationBehavior = this._addBehavior(
    new AnimationThreeBehavior(this._gltfObject, ThreeAssetManager.getGltf(AssetId.CHARACTER).animations)
);
```

```ts
public override init(): void {
    this.reset();
    super.init();
    this._animationBehavior.play(AnimationId.WALK);
}
```

`init()` resets the behavior, which stops every clip: a `play()` in the constructor would be undone. `play()` crossfades from the current clip. A missing clip throws with the list of available names.

#### Load assets

- An asset used everywhere is declared in `InitCommand._initThreeSharedAssets()`.
- An asset used by one or a few worlds is declared in their `declareAssets()`:

    ```ts
    public override declareAssets(): void {
        ThreeAssetManager.addGltf(AssetId.TREE, AssetUtils.GetPath('gltfs/tree.glb'));
    }
    ```

    Declaring the same id and path twice is ignored; the same id with another path throws.

- Read an asset in the actors' generation (`ThreeAssetManager.getGltf(id)`…), never in a view's constructor: it is not loaded yet.
- The loader's view is shown without loading, so it must not declare anything.

Compressed glTF works out of the box: Draco and meshopt are plugged in.

The game's 3D files come from `assets_source/assets.blend`. After changing it, export them again with `blender -b assets_source/assets.blend --python assets_source/export_gltfs.py`: it writes `boat.glb`, `lighthouse.glb`, `rocks.glb` and `tentacle.glb` to `public/assets/gltfs/`, Draco-compressed, without materials (the actors give their own), UVs or animations. Each object comes out in its asset's frame: the boat centred on its hull with its bow toward +Z and the sea at y = 0, the lamp and the projector at their pivot, facing +Z where their spot points (the boat's lamp is a searchlight in two objects: `Lampe`, its body, and `Verre`, its glass, the only part that glows), the lighthouse centred on its island, the tentacle (`Tentacule`, straight at its first frame, decimated to `TENTACLE_TRIANGLES`, 6000, enough to keep its suckers round and its club smooth) standing on its base centre along +Y with its suckers toward +Z, for `TentaclesThreeActor` to bend on the GPU, each rock at its own origin with its footprint seen from above (`footprintX`, `footprintZ`, `footprintRadius`: centre and equal-area radius) in its extras. A rock over `MAX_ROCK_TRIANGLES` (128) is simplified to the style of the others: the pieces that stay under 35 % of its height (pebbles, flat slabs) are dropped, the rest is merged into one eroded mass by a voxel remesh, cut flat at its base, decimated to `ROCK_TRIANGLES` (48) flat-shaded triangles and set back on its original ground. `RocksThreeActor` fits that footprint onto the rock's hitbox circle, so a rock is solid where it shows: only loose pebbles and corners stick out. The boat drops every piece with less than `BOAT_MIN_PART_AREA` (0.1 m²) of surface, then puts back on each of its looks the pieces of `Bateau` thicker than `DETAIL_MIN_THICKNESS` (2.5 cm: bollards, lifebuoys, rubbing strakes, bow posts, propeller and rudder; the ropes, antennas and thin planks stay out) and the parts of `Finitions`, a child of `Bateau` that finishes its wheelhouse (window sills, heads and mullions, the rear door, the roof rail, the funnel and the mast with its light). A damaged look only gets those whose support on `Bateau`, the closest point of the intact hull, is still there, so they go with the piece of hull they stood on. It comes in three looks, more and more damaged: `Bateau`, then `BateauAbime` and `BateauCasse`, children of `Bateau` in the hidden `Dégâts` collection; The pieces each look loses, carved from the previous one, are the children of the empties `EclatsAbime` and `EclatsCasse` beside them, and come out each with its pivot at its centre. The hull's wear (`HullModel.wear`: the share of the hits it can take before giving way) is spread over them, so every hit shows: `HullDamageThreeBehavior` gives the hull the next look as soon as its pieces start to go, and `HullDebrisThreeBehavior` holds in place those still to come and throws off each hit's share, at the boat's speed, in a cloud of dust (`DustThreeMaterial`, puffs moved on the GPU), then lets them sink. The script also adds `WaterMask` to `boat.glb`: a flat lid over the hull's outline at its lowest gunwale. `BoatThreeActor` draws it without colour after the hull and before everything else, and only on the pixels the hull covers (the hull marks them in the stencil buffer, which the scene pass and the renderer keep), so the sea, which reaches above the deck, stays out of the boat until a wave tops the gunwale, and still shows where a damaged look has lost a piece of its gunwale.

#### Sounds

The full guide, with examples for devs and non-devs, is [docs/audio.md](docs/audio.md).

`AudioManager` plays every sound through Web Audio, on a bus (`AudioBusId`: music, ambience, sfx, ui) whose volume is set in the "Audio" debug folder.

1. Put the file in `public/assets/sounds/`.
2. Add its id to `SoundId`, then register it in `SoundRegistry.init()`: path, bus, volume, pitch variation, priority. Every registered sound loads with the shared assets.
3. Play it: `AudioManager.play(SoundId.X)`, with optional `{ volume, pan, rate, cutoff, delay }`.

The game's sound design (waves, rain, thunder, whales, the engine, the hull, the searchlight), what plays when and how to tune it, is in [docs/audio.md](docs/audio.md), section 4. `AudioManager` reacts to the models' actions (`StormModel.onStrike`, `HornModel.onSound`, `RocksModel.onBoatCollide`, `HullModel.onHit` and `onBreak`); `AudioBoat` mixes the engine loops and creaks from `BoatModel`, `AudioLamp` the crank, coast and squeak from `LampModel` and the dynamo.

Music works the same way with `MusicId` and `MusicRegistry.init()`: path, volume, BPM, beats per bar, fade duration, and whether the switch waits for the next bar. A music file must loop on a whole number of bars. `AudioManager` picks the music each frame (`_getMusicId()`: nothing while the game is not running, else `_GAME_STATE_MUSIC` for the current `GameState`, which asks for no track today: the template tracks are only an example, forced from debug) and crosses from one track to the next with an equal-power fade, on the next bar of the track that is playing. A request made during a crossfade waits for it to end. In debug, the "music" list forces a track.

Ambience is set in `AmbienceRegistry.init()`, from sounds of `SoundRegistry` on the ambience bus. A bed (`AmbienceBedId`) is a loop whose pan drifts slowly; `AudioManager._updateAmbience()` sets its level each frame from the storm and the game phase (from the menu on). A scatter (`AmbienceScatterId`) plays one of its sounds at random intervals after a first delay, never the same twice in a row, with a random volume, pan and playback rate, through a low-pass; scatters play only while sailing.

Positioned sound: `AudioManager.playAt(SoundId.X, x, y, z)` plays a one-shot at a point of the world; a looping sound that follows an object is a behavior on its actor, `this._addBehavior(new SpatialSoundThreeBehavior(target, SoundId.X))`. The listener is the current camera, set by `MainThreeApp`. A sound's `refDistance` in `SoundRegistry` is the distance under which it plays at full volume; farther, it fades and gets duller. Panning, rolloff and the distance filter are tuned in Audio → Spatial; the panning is equal-power by default, for the arcade's stereo speakers (HRTF suits headphones). In debug, "playLeft" and "playRight" play the chosen sound beside the camera.

A music can have layers (`MusicLayerId`, `layers` in `MusicRegistry`): loops of the same length that start with it, each faded in between its `minIntensity` and `maxIntensity`. The intensity, from 0 to 1, is the strongest of the run's progress toward the lighthouse, the hull damage and the lamp's darkness, each weighted in Audio → Intensity. A snapshot (`AudioSnapshotId`) sets a master low-pass cutoff and a gain per bus, faded in: `AudioManager._getSnapshotId()` picks `LAMP_OFF` when the lamp is empty and `GAME_OVER` at game over; tune them in Audio → Mixer → Snapshots. A sound with a `duckAmount` above 0 lowers the music and ambience buses by that much while it plays. In debug, the "snapshot" list and "isIntensityForced" override the game.

The browser starts audio only after a first key, click or arcade button: a sound asked before that is skipped. When all voices are busy, a new sound takes the oldest voice of lower or equal priority, or is skipped.

#### Textures

What describes the image (`colorSpace`, `wrapping`) is given when declaring it:

```ts
ThreeAssetManager.addTexture(AssetId.BRICK, AssetUtils.GetPath('textures/brick.jpg'), { colorSpace: SRGBColorSpace });
```

What depends on the mesh (`repeat`, `offset`, `center`) is set in the actor on a clone, never on the cached texture: `const map = ThreeAssetManager.getTexture(AssetId.BRICK).clone();`. The clone shares the image and the GPU texture, and is disposed with the actor.

#### KTX2 textures (optional)

Not plugged in by default: it needs the renderer, adds 24 kB gzip and a 585 kB transcoder. To use GLBs with `KHR_texture_basisu`, add a method to `ThreeAssetManager`, which owns the glTF loader:

```ts
public enableKTX2(renderer: WebGPURenderer): void {
    this._gltfLoader.setKTX2Loader(new KTX2Loader().detectSupport(renderer));
}
```

`detectSupport()` needs an initialized WebGPU renderer, so call it before the entry view starts loading, at the start of `ThreeEngine.setEntryView()`: `await MainThreeApp.renderer.init(); ThreeAssetManager.enableKTX2(MainThreeApp.renderer);`. The transcoder is found and copied to the build by itself.

#### Many objects

No special class: an actor like the others.

- **Same geometry, same material**: `InstancedMesh`.
- **Different geometries, same material, one draw call**: `BatchedMesh`. It copies the geometries, so the sources can be disposed once added.
- **Static objects**: merge the geometries.

After `setMatrixAt`, set `instanceMatrix.needsUpdate = true` and call `computeBoundingSphere()`; otherwise frustum culling and raycasting keep the old positions. Use `setUsage(DynamicDrawUsage)` if instances move every frame. Raycasts return an `instanceId`. Geometries and materials taken from a glTF belong to the cache and are not disposed by the actor. A `BatchedMesh` is freed with `mesh.geometry.dispose()`, never `mesh.dispose()`: leaving a world disposes its actors, which come back when it is shown again, and `dispose()` leaves a `BatchedMesh` unusable.

#### Click a 3D object

The actor listens to pointer presses and raycasts from the current camera:

```ts
public override init(): void {
    this.reset();
    super.init();
    this._addCallbacks();
}

public override reset(): void {
    super.reset();
    this._removeCallbacks();
}

private _addCallbacks(): void {
    this._removeCallbacks();
    DomPointerManager.onPointerDown.add(this._onPointerDown);
}

private _removeCallbacks(): void {
    DomPointerManager.onPointerDown.remove(this._onPointerDown);
}

private readonly _onPointerDown = (event: PointerEvent): void => {
    const canvas = MainThreeApp.renderer.domElement;
    if (event.target !== canvas) return;
    const [intersection] = ThreeRaycasterManager.castFromCameraToPointer(
        MainThreeApp.currentCameraController.camera,
        [this._mesh],
        canvas
    );
    if (intersection) ScoreModel.increment();
};
```

A world calls its actors' `init()` when it is shown and their `reset()` when it is left, so the actor only listens while its world is shown. HTML views let clicks through to the canvas, except on their interactive elements. What a click changes beyond the actor, like a score, goes to a Model (here `ScoreModel`, one of the project's models). On an `InstancedMesh`, the intersection also gives the `instanceId`.

### HTML views

#### Add a view

1. Add its id to `HTMLViewId` in `constants/ViewId.ts`.
2. Create three files side by side in `views/htmls/<group>/`. The markup, `ScoreHTMLView.html`, has a single root with the `html-view` class:

    ```html
    <div class="html-view score">
        <p class="score-value"></p>
    </div>
    ```

    The class, `ScoreHTMLView.ts`, reads it as a string:

    ```ts
    import markup from './ScoreHTMLView.html?raw';
    import './ScoreHTMLView.scss';

    export default class ScoreHTMLView extends HTMLViewBase {
        private static readonly _VALUE_SELECTOR: string = '.score-value';

        private readonly _value: HTMLParagraphElement;

        constructor() {
            super(ViewId.HTML_SCORE, HTMLLayerId.UI_1, DomUtils.CreateElement(markup, HTMLDivElement));
            this._value = DomUtils.GetElement(this._htmlElement, ScoreHTMLView._VALUE_SELECTOR, HTMLParagraphElement);
        }

        public setScore(score: number): void {
            this._value.textContent = score.toString();
        }
    }
    ```

    Style it in `ScoreHTMLView.scss`, under the same `body { > #app, > #root { … } }` nesting as the other views.

3. Declare it in `HTMLEngine._declareViews()`: `this._viewBuilder.set(ViewId.HTML_SCORE, ScoreHTMLView);`.
4. Show and hide it with `HTMLEngine.show(ViewId.HTML_SCORE)` and `HTMLEngine.hide(ViewId.HTML_SCORE)`. A view is in the DOM only while it is shown; its `init()` and `reset()` run on show and hide.

Put data in the page with `textContent`, never `innerHTML`: text from a user, an API or a CMS could then run as code.

#### Layers

A view sits on one layer, `UI_1` to `UI_10`, in drawing order (`UI_10` on top). A layer holds one view at a time: showing a view on an occupied layer replaces the previous one with a crossfade. Put views that replace each other on the same layer, and views that coexist on different ones.

#### A view tied to a world, or free

- **Tied to a world**: the world's three view shows it in `init()` and hides it in `reset()`, as `InputsThreeView` does with `InputsHTMLView`. It then follows the world, switching behind the loader.
- **Free**: shown and hidden from anywhere (a button, an actor, a model), at once, without the loader.
- **At startup**: add it to `HTMLEngine._ENTRY_VIEW_IDS`.

#### Clicks

A shown view lets clicks through to the 3D; only its interactive elements (`a`, `button`, `input`, `select`, `textarea`, `label`, `[tabindex]`) take them. A view that must block the 3D, like a full-screen pause menu, sets `pointer-events: auto` on its shown root, as the loader does.

#### Fonts

Put the files in `public/assets/fonts/` and declare them in `styles/commons/fonts.scss`. `getAssetUrl()` points to `public/assets/`, and the build turns the path into a relative one:

```scss
@font-face {
    font-family: 'din-condensed';
    src: getAssetUrl('fonts/din_bold_c.woff2') format('woff2');
    font-weight: bold;
    font-display: swap;
}
```

### Rendering

#### A camera with controls

With controls such as OrbitControls, move the camera, not the controller's container (its rig), as `DebugThreeCameraController` does. An app adds a controller with `_addCameraController()` and switches with `setCurrentCameraController(CameraId.X)`.

#### Post-processing

- Turn it on with `MainThreeApp._DEFAULT_IS_POST_PROCESSING_ACTIVE`, or the `postProcessing` box of the debug panel ("Main App" folder).
- Build the effects in `MainThreeRenderPipeline._generateOutputNode()` with TSL nodes (`three/tsl`, effects from `three/addons/tsl/display/`): the base hands it the scene pass, and the chain ends with `renderOutput()` (tone mapping and color space), then `smaa()`.
- Remove the `smaa()` if performance requires it: it is the most expensive step of the chain.
- An object that fades where it meets the scene (soft particles: the lamp beam, the mist veils) goes on `ThreeLayerId.SOFT`, and its material reads its distance to the scene with `SceneDepthThreeShader.getGapNode()`, never with `viewportDepthTexture` or `viewportLinearDepth`, which copy the depth buffer every frame. `MainThreeRenderPipeline` draws that layer in a second pass, without MSAA and at `softResolutionScale` (half by default), then lays it over the scene: above the scene's other transparent objects, and not at all while post-processing is off.
- If the project has no post-processing:
    - delete `pipelines/threes/MainThreeRenderPipeline.ts`, but keep `pipelines/threes/bases/`: `ThreeAppBase` imports its type, which costs nothing in the build;
    - in `MainThreeApp`, delete the two `pipelines/` imports, `_DEFAULT_IS_POST_PROCESSING_ACTIVE`, the `setIsPostProcessingActive()` line in `init()`, `_generateRenderPipeline()`, and the `postProcessing` box in `_generateDebugFolder()`.

#### Layout

- The 3D fills its container, `#app`, which must have a size: the canvas fills it but never makes it grow.
- The scene's background is the page's: one line of CSS on `body`.
- To force a format (21:9, square…), change the container's size in `styles/commons/main.scss`; the camera and the renderer follow. The format fits the screen, centered, with the page's background around it:

    ```scss
    body {
        display: grid;
        place-items: center;

        > #app {
            width: min(100%, calc(100dvh * 21 / 9));
            aspect-ratio: 21 / 9;
        }
    }
    ```

    Edit the existing `body > #app` rule rather than adding one: its `height: 100%` would win over `aspect-ratio`.

- Phone notches: with `viewport-fit=cover` (already in `index.html`), the page goes under the notch and the bottom bar. The canvas stays full screen; an HTML view with content near the edges shifts it with `padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)`.

### Running

#### gsap

gsap moves with `TickerManager`, set up in `InitCommand._initGsap()`. A per-frame callback (Lenis…) goes on `TickerManager.add()`, never on `gsap.ticker.add()`: gsap puts its own ticker to sleep when no tween runs.

#### Hide and show the experience

The experience loads once and lives for the whole page. To hide it, hide `#app` in CSS and call `TickerManager.pause()`: no frame and no computation, gsap freezes too. To show it again, `TickerManager.play()` resumes without a time jump and without loading. In a single-page application, the 3D container belongs to the persistent layout, not to a page component.

### Arcade machine

#### Controls

The game runs on the Axis arcade machine through [`axis-api`](https://github.com/gobelins-axis/axis-api). `AxisManager` is the input layer: read the controls from it, never from the keyboard, so the game behaves the same on the machine and on a computer.

```ts
AxisManager.onButtonDown.add(this._onButtonDown);

private readonly _onButtonDown = (buttonKey: AxisButtonKey, gamepadId: AxisGamepadId): void => {
    if (buttonKey === AxisButtonKey.A && gamepadId === AxisGamepadId.GAMEPAD_1) this._jump();
};
```

The machine has two gamepads, `AxisGamepadId.GAMEPAD_1` on the left and `GAMEPAD_2` on the right, each with a joystick and five buttons (`axis-api` calls them groups).

- `AxisManager.getJoystickPosition(gamepadId)`: `{ x, y }` from `-1` to `1`, `y` up, to read in `update()`.
- `AxisManager.isButtonDown(buttonKey, gamepadId)`: for a button held down.
- `AxisManager.onJoystickQuickMove`: a direction, repeated while the joystick is held at its limit, for menus.

On a computer, by key position (AZERTY in brackets):

| Gamepad | Joystick up / down | Joystick left / right | A            | X   | I   | S     | W     |
| ------- | ------------------ | --------------------- | ------------ | --- | --- | ----- | ----- |
| 1       | W S (Z S)          | ← →                   | J            | K   | L   | ; (M) | Space |
| 2       | ↑ ↓                | A D (Q D)             | Q (A), Enter | X   | C   | V     | B     |

Z Q S D drive the game's moves, split like on the machine: Z S on joystick 1 (forward, backward), Q D on joystick 2 (left, right). The arrows fill the two other axes.

One USB or Bluetooth gamepad plugged into the development computer stands in for both of the machine's gamepads and for the gyro-dynamo controller, alongside the keyboard:

- left stick: the moves, like Z Q S D (up and down on joystick 1, left and right on joystick 2);
- d-pad: A X I S of gamepad 1 (down, right, left, up);
- face buttons A B X Y: A X I S of gamepad 2, in the same positions as the d-pad;
- LB and RB: W1 and W2;
- right stick, RT and LT: the gyro-dynamo controller (orientation, crank clockwise and counter-clockwise).

Press one of its buttons once so the browser detects it.

On the machine, the exit overlay (Home) and the machine's sleep pause `TickerManager`; canceling and waking up resume it. While `AxisManager` holds that pause, the buttons are not passed on to the game, nor is the X press that cancels the overlay. Off the machine the exit overlay is disabled: `Escape` (which `axis-api` treats as Home) neither shows it nor pauses the game. The check runs when Home is pressed, since the launcher may hand over its IPC after the page has started.

#### External controller (gyro-dynamo)

The gyro-dynamo is an alternative controller plugged into the machine: an Arduino announcing itself as `controller-gyro-dynamo`, with a 3-axis gyroscope, a dynamo crank and a recalibration button. `GyroDynamoManager` reads it:

- `GyroDynamoManager.yaw`, `pitch` and `roll`: the gyroscope's angles in radians (`yaw` positive to the left, `pitch` positive upward, `roll` positive leaning left), relative to a reference taken after each connection or calibration once the orientation has stayed within 3° for 1 s, or after 3 s at most when the controller is held in hand (the sensor's fusion takes a few seconds to settle after boot; the aim reads `0` meanwhile), or with `resetOrientation()`. The controller calibrates in its socle pointing at the screen, its play pose, which then reads `0`.
- `GyroDynamoManager.dynamoSpeed`: the crank's speed, positive clockwise and negative counter-clockwise, about `1` turning slowly and `7` quickly, `0` at rest; smoothed and with a deadzone (both tunable in `#debug`). The board sends the opposite sign: it is flipped on reading. It drops to `0` when the board sends nothing for 0.25 s, or disconnects (which also ends a calibration or a reference still settling).
- `isConnected`, `isCalibrating` (true from the board's `calibrating` event to its `calibrated` event or its first orientation after it, whichever comes first, that is while its recalibration button runs, never while a reference settles: the board sends no orientation while it calibrates, and the machine's launcher drops the `calibrated` line because the gyroscope library's debug output before it ends without `\r\n`), and the `onCalibrating` / `onCalibrated` Actions. The run's opening calibration ends with the board's `calibrated` event, however much the controller moved: the board's orientation is not reliable while it calibrates. Only a calibration started on the calibration screen counts, and only it shows there (`GameModel.isCalibrating`): one started in the menu is ignored. In `#debug`, the Gyro Dynamo folder counts the connections and the calibrations received.
- `recalibrate()`: takes a new reference the same way as after a calibration. The game does not call it: each run starts with a calibration that the scout triggers (`GameState.CALIBRATION`). It does nothing in the emulation, whose aim is absolute.
- `device`: what drives the lamp, `CONTROLLER` (the machine or the plugged board), `GAMEPAD` or `KEYBOARD` (the last one used in the emulation), so the HUD and the tutorial name the right control.

On the development computer the controller is emulated: the mouse position and the USB gamepad's right stick orient it, each left click (clockwise) or press on `R` (counter-clockwise), or on the gamepad's RT or LT, gives the crank a push that fades out, so tapping repeatedly cranks it: about 1 tapping slowly, about 7 tapping quickly, like the real crank. `T` or a click on the gamepad's right stick plays a 3 s recalibration (`calibrating` then `calibrated`) without moving the aim's reference. The board's sensor is mounted with its axes turned: its quaternion `(x, y, z)` becomes `(x, -z, y)` in three.js on reading (measured: pitch on x, roll on the sensor's y, yaw on the sensor's z), then the pitch and roll signs are flipped (measured pointing at the screen with the corrected firmware); the emulation sends the reverse.

To use the real board on the development computer, plug it in, open the page with `#debug` in Chrome or Edge and click `connect` in the `Serial Controllers` folder: `SerialControllerManager` reads it through Web Serial like the machine's launcher does (115200 baud, `type:ready`, `type:alternative`), and the emulation stops while it is connected. The page reconnects it by itself on later loads. Close any other program using the port (Arduino IDE serial monitor) first.

In the test scene, the cone just above the cube is a lamp that follows it (`FollowThreeBehavior`): `GyroOrientationThreeBehavior` orients it from the gyroscope's yaw, pitch and roll, within ±90° horizontally, ±45° vertically and ±90° of roll (tunable in `#debug`, where an axes helper on the lamp shows its roll), `LampCrankBehavior` feeds the crank to `LampModel`, which drains its charge while it shines and recharges it, and `LampPowerThreeBehavior` sets its light from that charge. The game's lamp on the boat uses the same model and power behavior.

#### Leaderboard, virtual keyboard, LEDs

Use the library directly with `import { Axis } from 'axis-api'`: its default import resolves to the wrong object under Vite. The LED strips go through `AxisManager.setStripsColor()`, driven by `LedManager`; a strip is written LED by LED through the launcher, so send a colour only when it changes, a few times per second at most. Its types are in `types/axis-api.d.ts`; complete them when you use something they don't cover, with every type name starting with `Axis`.

The leaderboard and the virtual keyboard go through `LeaderboardManager`: `getRows()` and `postRow()` read and write the board (`_LEADERBOARD_ID`, which must match the id the Axis hub gave the game; off the machine any id stores in `localStorage`), `openKeyboard()` / `closeKeyboard()` and the `onKeyboardInput` / `onKeyboardValidate` actions drive the keyboard. While it is open the game still receives the buttons: ignore them (`isKeyboardOpen`).

### Data

- **Registries**: reference data looked up by id, in `registries/`, set up in `InitCommand._initRegistries()`.
- **Models**: logic and state, in `models/`, set up in `InitCommand._initModels()`, after the registries they may read.

#### Add a game feature

1. **Its model** in `models/`: its state, `reset()` for a new run, `update(dt, …)` taking the controls it needs as parameters, its tuned values in `_DEFAULT_PARAMS` and `setupDebug(folder)`. It reads the models it depends on (`BoatModel.x`), never the reverse, and signals what happens with `Action`s (`onHit`). A model that reacts to another one's `Action` adds its listener in its `init()`, called from `InitCommand._initModels()`.
2. **In `GameManager`**: reset it in `_resetModels()`, update it at its place in the update of its phase (`_updateSailing()` for a `GameState.SAILING` feature), read its controls there, and set up its debug in `_setupDebug()`. Only the models of the current phase run.
3. **Its display**: an actor of `GameThreeView`, or a behavior on an existing actor, that reads the model in `update()`; an HTML view that listens to its `Action`s.

### Deploying

`npm run build` writes Vite's hashed files (JS, CSS, WASM) to `dist/static/` and the public assets, unhashed, to `dist/assets/`. On the host:

- `/static/*`: `Cache-Control: public, max-age=31536000, immutable`;
- `/assets/*` and `index.html`: `no-cache`, revalidated on each visit.

Never cache `/assets/*` as immutable: models and textures would stay frozen after a redeploy.

Each push to `main` deploys to GitHub Pages (`.github/workflows/deploy.yml`): `npm ci`, `npm run verify`, `npm run build`, then `dist/` goes online at https://lebenjos.github.io/gobelins-gamejam-2026/. Work happens on branches merged into `develop`, and `develop` is merged into `main` to release. GitHub Pages cannot set headers: every file is cached for 10 minutes, so a redeploy can take that long to show.

## 🐛 Debug mode

Add `#debug` to the URL: `http://localhost:5173/#debug`.

- `Left Shift + H`: toggle the debug panel and the stats-gl boxes (FPS, CPU and GPU time per frame)
- `Left Shift + C`: toggle the debug camera (OrbitControls)
- `Left Shift + W`: toggle wireframe
- `Left Shift + 1` to `6`: force a zone over the whole sea (neutral, fog, typhoon, ghosts, rocks, kraken); `Left Shift + 0` brings the map back. The choice stays in the URL (`?zone=fog`), so it survives a reload
- `?start=lighthouse` (or Show in "9 · Arrival"): start the run 70 m from the lighthouse, 20 m before the arrival takes the boat over, heading for it, to work on the arrival; `?start=kraken` (or Show in "13 · Kraken") starts it 20 m before the Kraken ring; any other Show removes it
- `?device=machine` (or `forcedDevice` in the Gyro Dynamo folder): show the screens and flow of another setup (`controller`, `gamepad`, `keyboard`, `machine`), for example the machine without the controller from the dev computer
- `Left Shift + M`, in the game world: hide or show the map of the zones in the bottom right corner, shown by default, with the route, the lighthouse and the boat; the zone the boat is in is underlined in the legend
- `Left Ctrl + Click`, with the debug camera on: center it on an object

The panel puts what changes the look first, for the art direction, and the rest in "Dev":

- "Search" filters the panel while typing: every word must appear in the label or in its folders ("water foam", "fog color"). Clearing it folds the folders back.
- "Changes" lists each value changed since the page loaded, as "folder › label: before → after"; clicking one puts it back. "Show before" shows the values as they were, to compare, and "Show after" brings the changes back; "Reset all" puts everything back. A changed value is drawn in orange, with a dot on its folders (blue while showing before).
- "Shortcuts" lists the debug keys with the keyboard's own letters.
- Then one numbered section per moment of the game, in the order a player meets them: "1 · Menu", "2 · Calibration", "3 · At sea", "4 · Rocks zone", "5 · Fog zone", "6 · Typhoon zone", "7 · Ghost ships zone", "8 · Shipwreck", "9 · Arrival", "10 · Repair". Each one starts with a sentence saying what is seen there and a "Show" button that puts the game there (the zone forced over the whole sea, the boat unsinkable while sailing, the boat sunk for the shipwreck), then one folder per thing on screen ("Sea", "Fog", "Lighthouse", "Camera", "Screen" for the HTML screen…), main settings first, technical ones in a "Details" folder. "3 · At sea" sets what shows in every zone; a zone section only holds what that zone changes on top of it. The sections and their folders are listed in `DebugSectionRegistry`; an actor puts a value in one with `DebugManager.getSectionFolder(DebugSectionId.SEA, 'Sea')`.
- "Dev" holds the rest: "Experience" shows the refresh rate, the frame budget, the JS time per frame and the dropped frames, and can pause the experience; "Main App" shows the draw calls and triangles of the last frame; then the controllers, the audio and the game models.

Labels are shown as words ("Foam softness"); the code names stay in the exported file. Keys typed in a panel field do not reach the game nor the debug shortcuts.

Values tuned in the panel can be handed over and written into the code:

1. "Export changes", at the top of the panel, downloads `debug-values.json`: each value changed since the page loaded, by folder path and label, with its value before (`from`) and after (`to`), colours as hex. A reload forgets the changes: export before.
2. "Import changes" applies such a file to the panel, to look at someone's tuning or carry on with it. An entry whose folder or label no longer exists is listed in an error; the others still apply.
3. `npm run debug-values:apply -- debug-values.json` writes the `to` values into the code: for each entry, it looks for a declaration named after the label (or the binding key, `_DEFAULT_LABEL`, `_LABEL`, or a constant ending in `_LABEL`) whose literal equals `from`, preferring the files and objects named like the entry's folders, and replaces the literal. It prints what it wrote, and lists what it could not place (no such literal, several candidates, a computed default): set those by hand. Review the diff before committing.

## 📦 Optional libraries

Installed but not imported anywhere: they cost nothing in the build until you import them.

- **Physics**: `@dimforge/rapier3d`. Import it dynamically; a static import adds a top-level await to the entry chunk.
    ```ts
    const RAPIER = await import('@dimforge/rapier3d');
    ```
- **Custom shader materials**: `three-custom-shader-material` extends materials with GLSL for `WebGLRenderer`, so it does not run with `WebGPURenderer`. Write node materials in TSL instead.

Remove the ones you don't use: `npm uninstall <name>`.

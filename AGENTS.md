# Three.js experience project

Generated from `@benjos/create-boilerplate` (template `three/experience/vanilla`). Three.js r187 with `WebGPURenderer` (it falls back to WebGL 2 by itself) and TSL, TypeScript strict, Vite, SCSS, GSAP, Tweakpane and stats-gl for debug.

Before adding anything, read the recipes in `readme.md`: worlds, actors, behaviors, Blender objects, animations, assets, textures, clicking 3D objects, HTML views, layers, fonts, post-processing, layout, deploying. Follow them rather than inventing another way.

Reuse what exists before writing a helper: `@benjos/cookware` (`Action`, `TickerManager`, `Dom*Manager`, `AssetUtils`, `DomUtils`) and `@benjos/spices` (`DomEvent`, `KeyboardCode`, `AnimationPlayState`).

## Architecture

- `main.ts` → `Experience` → `InitCommand.load()` then `InitCommand.init()` (utils, registries, models, managers, libs, shared assets, three shared assets, engines) → entry views.
- **Engines**, one per technology: `HTMLEngine` (HTML views on layers), `ThreeEngine` (holds `LoaderThreeApp` and `MainThreeApp`).
- **Apps** (`ThreeAppBase`): a scene, camera controllers, a renderer, an optional render pipeline for post-processing, and worlds switched behind the loader (`setCurrentView`).
- **Worlds** (`ThreeViewBase`, `views/threes/worlds/`): generate their actors on first `init()`.
- **Actors** (`ThreeActorBase`, `ThreeGltfActorBase`): what is in the scene; create, own and free their content, combine behaviors.
- **Behaviors** (`ThreeBehaviorBase`): something an actor does, reusable by any actor (spin, play an animation, react to a click or a key…), on a target given by the actor; added in the actor's constructor with `_addBehavior()`.
- **Models** (`models/`): logic and state, no rendering, emit `Action`s. Managers, views, actors and behaviors read models; a model never uses a manager or a view, only the models it depends on (reads their state, calls their methods: `RocksModel` bounces `BoatModel` and hits `HullModel`), in one direction (no cycle). Controls reach it as parameters, from `GameManager`.
- **Registries** (`registries/`): reference data looked up by id.
- **Game**: `GameManager` runs it while `GameThreeView` is shown (`start()`, `stop()`). Each frame, before the worlds render, it reads the controls from `AxisManager` and `GyroDynamoManager`, turns them into game intents and updates, in order, only the models of the current `GameState` (`reset()` starts a run, `update(dt, …)` advances it). It hands each model its debug folder. `GameModel` walks the phases in its `_SEQUENCE` with `next()`; a phase joins the sequence when it is integrated.
- **HTML views** (`HTMLViewBase`): `.html`, `.scss` and `.ts` side by side, on a layer `UI_1`…`UI_10`, in the DOM only while shown.
- Placement rule: exists without display → Model; something an actor does that may be reused, tuned or switched off (a movement, an animation, a reaction to a click or a key) → Behavior; otherwise → Actor.

## Conventions

These are not all enforced by ESLint; follow them.

- **Singletons** are `export default new X()`. A singleton's constructor never reads another singleton; what depends on one goes in `init()`, called in order by `InitCommand`.
- **Lifecycle**: worlds, actors, behaviors and HTML views are shown and left many times: `init()` starts with `this.reset();` then `super.init();`, and `reset()` starts with `super.reset();` and undoes what `init()` did. Apps, engines and managers are initialized once and have no `reset()`. `dispose()` only frees GPU memory the class created, never a cached asset. Keep these explicit calls even when they look redundant.
- **Construction**: constructors read as `this._x = this._generateX();`, one line per step. `_generateX()` creates, attaches and returns. In apps, the subclass says what to create (`_generateCameraController()` returns `new X()`) and the base wires it.
- **Callbacks**: arrow properties `private readonly _onX = (): void => {}`. Add them in `_addCallbacks()`, which starts with `_removeCallbacks()`; call it from `init()` (or `enable()`) and `_removeCallbacks()` from `reset()` (or `disable()`).
- **Guards**: an `if` goes with whoever owns its condition. At the call site when it says whether the caller needs the call (`if (DebugManager.isActive) this._setupDebug();`), inside the function when it protects what the function does.
- **Ids** are `as const` objects with a derived union type (`constants/ViewId.ts`), never `enum`. Blender object names go in `Object3DId`, clip names in `AnimationId`.
- **Naming**: one file per class, same name; folders plural (`threes`, `htmls`); classes are subject + technology + kind (`TreeThreeActor`, `ScoreHTMLView`, `ForestThreeView`), abstract ones end in `Base`. "Gltf" for 3D files, never "model" (a Model is logic). One word per concept.
- **Performance**: the game must run on small configs. Nothing allocated each frame (reuse vectors and objects, preallocate pools), few draw calls (`InstancedMesh` for repeated objects), no shadow, environment map, light or pass that the result does not need, and no work for what is hidden.
- **Values**: what is tuned goes in `_DEFAULT_PARAMS`, copied to `_params` and bound in `setupDebug(folder)`; fixed data in `static readonly` constants, or a registry when looked up by id.
- **Members**: explicit visibility; private and protected `_camelCase`; constants `private static readonly _UPPER_CASE: Type`, values as `_DEFAULT_*`; fields set outside the constructor with `declare private _x: T`. Order: statics, fields, constructor, then the rest, with `reset` right after `init`, and `update`, `dispose`, `setupDebug` and the getters last. Empty hooks have a `//` body.
- **No code comments**: names carry the meaning; reasons go in the commit message.
- **No logical assignment** (`??=`, `||=`, `&&=`): write `if (!x) x = y;`.
- **Game controls** come from `AxisManager` (the Axis arcade machine) and `GyroDynamoManager` (the gyro-dynamo controller), never from `DomKeyboardManager` or `DomPointerManager`, which stay for debug shortcuts and emulation.
- **DOM events** use spices (`DomEvent.CLICK`, `KeyboardCode.KEY_C`), never string literals. Debug-only code (Tweakpane titles, labels, ranges) may use literals.
- **three**: never override a three.js method; use the template's helper instead (`_generateOutputNode()` in render pipelines). Shaders are node materials written in TSL (`three/webgpu`, `three/tsl`), never GLSL, `ShaderMaterial` or `onBeforeCompile`: they must run on WebGPU and on its WebGL 2 fallback. Read an asset in the actors' generation, never in a view's constructor.
- **HTML views**: markup in a `.html` file with a single `html-view` root, read with `?raw` and `DomUtils.CreateElement()`. Put data in the page with `textContent`, never `innerHTML`. A view lets clicks through; only interactive elements take them.
- **SCSS** lives next to its view in `views/`, or in `styles/`, nowhere else. `@use` takes relative paths (the `@/` alias does not work in Sass).
- **Failures** stop visibly with `throw new Error('[ClassName]: message')`; no retry or fallback.
- **Extension points are deliberate**: empty hooks (`init()` with a `//` body), empty `InitCommand` steps (`_initRegistries`, `_initModels`, `_initSharedAssets`), overrides that only call `super`, and `Action`s nobody listens to yet (`onCameraControllerChange`, `onViewChange`, `onToggleVisibility`). They are not dead code: keep them.
- **`LoaderManager` aggregates several asset sources** (three today, others later). Its multi-source shape, such as `if (!ThreeAssetManager.isLoaded) return false; return true;`, is deliberate: do not simplify it.
- `Template*` classes and `template.*` assets are examples to replace.

## Verification

Run `npm run verify` (types, ESLint with zero warnings, Prettier), then `npm run build`. For anything visible, check it in the browser with `npm run dev`, with and without `#debug`, and switch worlds.

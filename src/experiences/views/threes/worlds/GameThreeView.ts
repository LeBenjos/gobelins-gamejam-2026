import { AssetId } from '@/constants/AssetId';
import { GameState } from '@/constants/GameState';
import { TutorialPageId } from '@/constants/TutorialPageId';
import { ViewId, type HTMLViewId } from '@/constants/ViewId';
import HTMLEngine from '@/engines/htmls/HTMLEngine';
import DebugManager from '@/managers/DebugManager';
import DomKeyboardManager from '@/managers/doms/DomKeyboardManager';
import GameManager from '@/managers/GameManager';
import ThreeAssetManager from '@/managers/threes/ThreeAssetManager';
import GameModel from '@/models/GameModel';
import TutorialModel from '@/models/TutorialModel';
import FoamThreeShader from '@/shaders/threes/FoamThreeShader';
import Waves from '@/tools/Waves';
import type ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import ThreeViewBase from '@/views/threes/bases/ThreeViewBase';
import { AssetUtils } from '@benjos/cookware';
import { KeyboardCode } from '@benjos/spices';
import { SRGBColorSpace, type Scene } from 'three';
import AtmosphereThreeActor from './actors/AtmosphereThreeActor';
import BoatThreeActor from './actors/BoatThreeActor';
import BoatSinkFoamThreeActor from './actors/BoatSinkFoamThreeActor';
import BoatSprayThreeActor from './actors/BoatSprayThreeActor';
import BoatHullFoamThreeActor from './actors/BoatHullFoamThreeActor';
import BoatWakeThreeActor from './actors/BoatWakeThreeActor';
import GhostsThreeActor from './actors/GhostsThreeActor';
import GridThreeActor from './actors/GridThreeActor';
import HitboxesThreeActor from './actors/HitboxesThreeActor';
import LighthouseMistThreeActor from './actors/LighthouseMistThreeActor';
import LighthouseThreeActor from './actors/LighthouseThreeActor';
import LightningThreeActor from './actors/LightningThreeActor';
import LogoThreeActor from './actors/LogoThreeActor';
import MistVeilsThreeActor from './actors/MistVeilsThreeActor';
import RainThreeActor from './actors/RainThreeActor';
import RockFoamThreeActor from './actors/RockFoamThreeActor';
import RocksThreeActor from './actors/RocksThreeActor';
import RoutesThreeActor from './actors/RoutesThreeActor';
import SkyThreeActor from './actors/SkyThreeActor';
import KrakenEyeThreeActor from '@/views/threes/worlds/actors/KrakenEyeThreeActor';
import TentacleFoamThreeActor from '@/views/threes/worlds/actors/TentacleFoamThreeActor';
import TentacleSprayThreeActor from '@/views/threes/worlds/actors/TentacleSprayThreeActor';
import TentaclesThreeActor from '@/views/threes/worlds/actors/TentaclesThreeActor';
import TornadoesThreeActor from './actors/TornadoesThreeActor';
import WaterThreeActor from './actors/WaterThreeActor';
import ZonesThreeActor from './actors/ZonesThreeActor';

export default class GameThreeView extends ThreeViewBase {
    private static readonly _STATE_HTML_VIEW_IDS: ReadonlyMap<GameState, readonly HTMLViewId[]> = new Map<
        GameState,
        readonly HTMLViewId[]
    >([
        [GameState.MENU, [ViewId.HTML_MENU]],
        [GameState.INTRO, [ViewId.HTML_CUTSCENE]],
        [GameState.CALIBRATION, [ViewId.HTML_CALIBRATION]],
        [GameState.SAILING, [ViewId.HTML_HUD]],
        [GameState.ARRIVAL, []],
        [GameState.OUTRO, [ViewId.HTML_CUTSCENE]],
        [GameState.REPAIR, [ViewId.HTML_REPAIR]],
        [GameState.GAME_OVER, [ViewId.HTML_GAME_OVER]],
    ]);
    private static readonly _TUTORIAL_PAGE_HTML_VIEW_IDS: ReadonlyMap<TutorialPageId, readonly HTMLViewId[]> = new Map<
        TutorialPageId,
        readonly HTMLViewId[]
    >([
        [TutorialPageId.PITCH, [ViewId.HTML_TUTORIAL_BOARD, ViewId.HTML_PITCH]],
        [TutorialPageId.SETUP, [ViewId.HTML_TUTORIAL_BOARD, ViewId.HTML_TUTORIAL_SETUP]],
        [TutorialPageId.SCOUT, [ViewId.HTML_TUTORIAL_BOARD, ViewId.HTML_TUTORIAL_SCOUT]],
        [TutorialPageId.CAPTAIN, [ViewId.HTML_TUTORIAL_BOARD, ViewId.HTML_TUTORIAL_CAPTAIN]],
        [TutorialPageId.TOOLS, [ViewId.HTML_TUTORIAL_BOARD, ViewId.HTML_TUTORIAL_TOOLS]],
    ]);
    private static readonly _TOGGLE_DEBUG_VIEWS_KEYS: string[] = [KeyboardCode.SHIFT_LEFT, KeyboardCode.KEY_M];
    private static readonly _DEFAULT_ARE_DEBUG_VIEWS_SHOWN: boolean = true;
    private static readonly _DEBUG_HTML_VIEW_IDS: readonly HTMLViewId[] = [
        ViewId.HTML_ZONE_MAP,
        ViewId.HTML_LED_STRIPS,
    ];

    private _shownHTMLViewIds: readonly HTMLViewId[] = [];
    private _areDebugViewsShown = GameThreeView._DEFAULT_ARE_DEBUG_VIEWS_SHOWN;

    constructor(scene: Scene) {
        super(ViewId.THREE_GAME, scene);
    }

    public override declareAssets(): void {
        ThreeAssetManager.addGltf(AssetId.THREE_GLTF_BOAT, AssetUtils.GetPath('gltfs/boat.glb'));
        ThreeAssetManager.addGltf(AssetId.THREE_GLTF_LIGHTHOUSE, AssetUtils.GetPath('gltfs/lighthouse.glb'));
        ThreeAssetManager.addGltf(AssetId.THREE_GLTF_ROCKS, AssetUtils.GetPath('gltfs/rocks.glb'));
        ThreeAssetManager.addGltf(AssetId.THREE_GLTF_TENTACLE, AssetUtils.GetPath('gltfs/tentacle.glb'));
        ThreeAssetManager.addTexture(AssetId.THREE_TEXTURE_LOGO, AssetUtils.GetPath('images/logo.webp'), {
            colorSpace: SRGBColorSpace,
        });
    }

    public override init(): void {
        this.reset();
        super.init();
        GameManager.start();
        this._addCallbacks();
        this._showStateHTMLView(GameModel.state);
        if (DebugManager.isActive) this._updateDebugViews();
    }

    public override reset(): void {
        super.reset();
        GameManager.stop();
        this._removeCallbacks();
        for (const htmlViewId of this._shownHTMLViewIds) void HTMLEngine.hide(htmlViewId);
        this._shownHTMLViewIds = [];
        for (const htmlViewId of GameThreeView._DEBUG_HTML_VIEW_IDS) void HTMLEngine.hide(htmlViewId);
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        GameModel.onStateChange.add(this._onGameStateChange);
        if (DebugManager.isActive) DomKeyboardManager.onKeyDown.add(this._onKeyDown);
        TutorialModel.onPageChange.add(this._onTutorialPageChange);
    }

    private _removeCallbacks(): void {
        GameModel.onStateChange.remove(this._onGameStateChange);
        DomKeyboardManager.onKeyDown.remove(this._onKeyDown);
        TutorialModel.onPageChange.remove(this._onTutorialPageChange);
    }

    private readonly _onGameStateChange = (state: GameState): void => {
        this._showStateHTMLView(state);
    };

    private readonly _onKeyDown = (e: KeyboardEvent): void => {
        if (e.repeat) return;
        if (DomKeyboardManager.areAllKeysDown(GameThreeView._TOGGLE_DEBUG_VIEWS_KEYS)) this._toggleDebugViews();
    };

    private _toggleDebugViews(): void {
        this._areDebugViewsShown = !this._areDebugViewsShown;
        this._updateDebugViews();
    }

    private _updateDebugViews(): void {
        for (const htmlViewId of GameThreeView._DEBUG_HTML_VIEW_IDS) {
            if (this._areDebugViewsShown) void HTMLEngine.show(htmlViewId);
            else void HTMLEngine.hide(htmlViewId);
        }
    }

    private readonly _onTutorialPageChange = (page: TutorialPageId): void => {
        if (GameModel.state === GameState.TUTORIAL) this._showTutorialPageHTMLView(page);
    };

    private _showStateHTMLView(state: GameState): void {
        if (state === GameState.TUTORIAL) {
            this._showTutorialPageHTMLView(TutorialModel.page);
            return;
        }
        const htmlViewIds = GameThreeView._STATE_HTML_VIEW_IDS.get(state);
        if (!htmlViewIds) throw new Error(`[GameThreeView]: no HTML view for the state '${state}'`);
        this._showHTMLViews(htmlViewIds);
    }

    private _showTutorialPageHTMLView(page: TutorialPageId): void {
        const htmlViewIds = GameThreeView._TUTORIAL_PAGE_HTML_VIEW_IDS.get(page);
        if (!htmlViewIds) throw new Error(`[GameThreeView]: no HTML view for the tutorial page '${page}'`);
        this._showHTMLViews(htmlViewIds);
    }

    private _showHTMLViews(htmlViewIds: readonly HTMLViewId[]): void {
        for (const htmlViewId of this._shownHTMLViewIds) {
            if (!htmlViewIds.includes(htmlViewId)) void HTMLEngine.hide(htmlViewId);
        }
        this._shownHTMLViewIds = htmlViewIds;
        for (const htmlViewId of htmlViewIds) void HTMLEngine.show(htmlViewId);
    }

    protected override _generateActors(): ThreeActorBase[] {
        const waves = new Waves();
        const atmosphere = new AtmosphereThreeActor(this._scene);
        const rocks = new RocksThreeActor(
            atmosphere.horn,
            atmosphere.noisyFog,
            atmosphere.lantern,
            atmosphere.lampBeam,
            atmosphere.sheen
        );
        const boat = new BoatThreeActor(waves, atmosphere.lampBeam, atmosphere.lantern, atmosphere.sheen);
        const foam = new FoamThreeShader(waves, atmosphere.noisyFog, atmosphere.lampBeam, atmosphere.lantern);
        const rain = new RainThreeActor(waves, atmosphere.noisyFog, atmosphere.lampBeam, atmosphere.lantern);
        const actors: ThreeActorBase[] = [
            atmosphere,
            new SkyThreeActor(atmosphere.noisyFog),
            new LightningThreeActor(atmosphere.noisyFog),
            new WaterThreeActor(
                waves,
                atmosphere.lantern,
                atmosphere.ghostLights,
                atmosphere.lampBeam,
                atmosphere.horn,
                atmosphere.noisyFog,
                rain.ripples
            ),
            new GhostsThreeActor(atmosphere.noisyFog, atmosphere.lampBeam, atmosphere.horn),
            new TornadoesThreeActor(atmosphere.noisyFog, atmosphere.lampBeam, atmosphere.horn),
            new TentaclesThreeActor(
                atmosphere.horn,
                atmosphere.noisyFog,
                atmosphere.lantern,
                atmosphere.lampBeam,
                atmosphere.sheen
            ),
            new MistVeilsThreeActor(atmosphere.noisyFog, atmosphere.lampBeam, boat.lampShadow),
            new LighthouseThreeActor(atmosphere.noisyFog, atmosphere.sheen),
            new LighthouseMistThreeActor(atmosphere.noisyFog),
            new LogoThreeActor(atmosphere.noisyFog),
            rocks,
            new RockFoamThreeActor(foam, rocks),
            new BoatWakeThreeActor(waves, foam),
            new BoatHullFoamThreeActor(foam),
            new BoatSinkFoamThreeActor(foam),
            new BoatSprayThreeActor(waves, foam),
            new KrakenEyeThreeActor(atmosphere.noisyFog, foam),
            new TentacleFoamThreeActor(foam),
            new TentacleSprayThreeActor(waves, foam),
            boat,
            rain,
        ];
        if (DebugManager.isActive) {
            actors.push(new GridThreeActor(), new HitboxesThreeActor(), new RoutesThreeActor(), new ZonesThreeActor());
        }
        for (const actor of actors) this.add(actor);
        return actors;
    }
}

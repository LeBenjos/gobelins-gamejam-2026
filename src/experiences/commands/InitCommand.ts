import HTMLEngine from '@/engines/htmls/HTMLEngine';
import ThreeEngine from '@/engines/threes/ThreeEngine';
import AudioManager from '@/managers/AudioManager';
import AxisManager from '@/managers/AxisManager';
import DebugManager from '@/managers/DebugManager';
import DomKeyboardManager from '@/managers/doms/DomKeyboardManager';
import DomPointerManager from '@/managers/doms/DomPointerManager';
import DomResizeManager from '@/managers/doms/DomResizeManager';
import GameManager from '@/managers/GameManager';
import LedManager from '@/managers/LedManager';
import GyroDynamoManager from '@/managers/GyroDynamoManager';
import LeaderboardManager from '@/managers/LeaderboardManager';
import LoaderManager from '@/managers/LoaderManager';
import SerialControllerManager from '@/managers/SerialControllerManager';
import ThreeAssetManager from '@/managers/threes/ThreeAssetManager';
import GameModel from '@/models/GameModel';
import AmbienceRegistry from '@/registries/AmbienceRegistry';
import ControlRegistry from '@/registries/ControlRegistry';
import DebugSectionRegistry from '@/registries/DebugSectionRegistry';
import GameOverTextRegistry from '@/registries/GameOverTextRegistry';
import IconRegistry from '@/registries/IconRegistry';
import MusicRegistry from '@/registries/MusicRegistry';
import SoundRegistry from '@/registries/SoundRegistry';
import ZoneRegistry from '@/registries/ZoneRegistry';
import VideoRegistry from '@/registries/VideoRegistry';
import ThreeRaycasterManager from '@/managers/threes/ThreeRaycasterManager';
import TickerManager from '@/managers/TickerManager';
import { AssetUtils } from '@benjos/cookware';
import gsap from 'gsap';

class InitCommand {
    public async load(): Promise<void> {
        await Promise.all([DebugManager.load(), ThreeEngine.load()]);
    }

    public init(): void {
        this._initUtils();
        this._initRegistries();
        this._initModels();
        this._initManagers();
        this._initLibs();
        this._initSharedAssets();
        this._initThreeSharedAssets();
        this._initEngines();
    }

    private _initUtils(): void {
        AssetUtils.Init();
    }

    private _initRegistries(): void {
        SoundRegistry.init();
        MusicRegistry.init();
        AmbienceRegistry.init();
        ZoneRegistry.init();
        DebugSectionRegistry.init();
        IconRegistry.init();
        ControlRegistry.init();
        VideoRegistry.init();
        GameOverTextRegistry.init();
    }

    private _initModels(): void {
        GameModel.init();
    }

    private _initManagers(): void {
        DebugManager.init();

        TickerManager.init();

        DomKeyboardManager.init();
        DomPointerManager.init();
        DomResizeManager.init();

        AxisManager.init();
        SerialControllerManager.init();
        GyroDynamoManager.init();
        LeaderboardManager.init();

        AudioManager.init();

        GameManager.init();
        LedManager.init();

        ThreeAssetManager.init();
        ThreeRaycasterManager.init();

        LoaderManager.init();
    }

    private _initLibs(): void {
        this._initGsap();
    }

    private _initGsap(): void {
        gsap.ticker.remove(gsap.updateRoot);
        TickerManager.add(this._updateGsap);
        this._updateGsap();
    }

    private readonly _updateGsap = (): void => {
        gsap.updateRoot(TickerManager.elapsedTime);
    };

    private _initSharedAssets(): void {
        //
    }

    private _initThreeSharedAssets(): void {
        //
    }

    private _initEngines(): void {
        HTMLEngine.init();
        ThreeEngine.init();
    }
}

export default new InitCommand();

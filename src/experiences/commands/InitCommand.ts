import { AssetId } from '@/constants/AssetId';
import HTMLEngine from '@/engines/htmls/HTMLEngine';
import ThreeEngine from '@/engines/threes/ThreeEngine';
import AudioManager from '@/managers/AudioManager';
import AxisManager from '@/managers/AxisManager';
import DebugManager from '@/managers/DebugManager';
import DomKeyboardManager from '@/managers/doms/DomKeyboardManager';
import DomPointerManager from '@/managers/doms/DomPointerManager';
import DomResizeManager from '@/managers/doms/DomResizeManager';
import GameManager from '@/managers/GameManager';
import GyroDynamoManager from '@/managers/GyroDynamoManager';
import LoaderManager from '@/managers/LoaderManager';
import SerialControllerManager from '@/managers/SerialControllerManager';
import ThreeAssetManager from '@/managers/threes/ThreeAssetManager';
import GameModel from '@/models/GameModel';
import AmbienceRegistry from '@/registries/AmbienceRegistry';
import MusicRegistry from '@/registries/MusicRegistry';
import SoundRegistry from '@/registries/SoundRegistry';
import ThreeRaycasterManager from '@/managers/threes/ThreeRaycasterManager';
import TickerManager from '@/managers/TickerManager';
import { AssetUtils } from '@benjos/cookware';
import gsap from 'gsap';
import { NoColorSpace } from 'three';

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

        AudioManager.init();

        GameManager.init();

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
        ThreeAssetManager.addHDR(AssetId.THREE_HDR_TEMPLATE, AssetUtils.GetPath('hdrs/template.hdr'));
        ThreeAssetManager.addGltf(AssetId.THREE_GLTF_TEMPLATE, AssetUtils.GetPath('gltfs/template.glb'));
        ThreeAssetManager.addTexture(AssetId.THREE_TEXTURE_TEMPLATE, AssetUtils.GetPath('textures/template.jpg'), {
            colorSpace: NoColorSpace,
        });
        ThreeAssetManager.addFont(AssetId.THREE_FONT_TEMPLATE, AssetUtils.GetPath('fonts/template.typeface.json'));
    }

    private _initEngines(): void {
        HTMLEngine.init();
        ThreeEngine.init();
    }
}

export default new InitCommand();

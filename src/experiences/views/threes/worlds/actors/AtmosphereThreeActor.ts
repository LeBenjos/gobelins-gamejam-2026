import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import TickerManager from '@/managers/TickerManager';
import StormModel from '@/models/StormModel';
import HornThreeShader from '@/shaders/threes/HornThreeShader';
import LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import GhostLightsThreeShader from '@/shaders/threes/GhostLightsThreeShader';
import LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import SheenThreeShader from '@/shaders/threes/SheenThreeShader';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { DirectionalLight, Group, HemisphereLight, type Scene } from 'three';
import type { FolderApi } from 'tweakpane';

interface AtmosphereParams {
    lightIntensity: number;
    flashIntensity: number;
}

export default class AtmosphereThreeActor extends ThreeActorBase {
    private static readonly _DEFAULT_SKY_COLOR: number = 0x000000;
    private static readonly _DEFAULT_GROUND_COLOR: number = 0x000000;
    private static readonly _DEFAULT_PARAMS: AtmosphereParams = {
        lightIntensity: 0.21,
        flashIntensity: 1.5,
    };
    private static readonly _DEBUG_SKY_COLOR: number = 0x9fb4d8;
    private static readonly _DEBUG_GROUND_COLOR: number = 0x1b2638;
    private static readonly _DEBUG_HEMISPHERE_INTENSITY: number = 1.2;
    private static readonly _DEBUG_SUN_INTENSITY: number = 2;
    private static readonly _DEBUG_SUN_POSITION_X: number = 5;
    private static readonly _DEBUG_SUN_POSITION_Y: number = 10;
    private static readonly _DEBUG_SUN_POSITION_Z: number = 3;

    private readonly _scene: Scene;
    private readonly _params: AtmosphereParams = { ...AtmosphereThreeActor._DEFAULT_PARAMS };
    private readonly _lampBeam: LampBeamThreeShader;
    private readonly _lantern: LanternThreeShader;
    private readonly _ghostLights: GhostLightsThreeShader;
    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _horn: HornThreeShader;
    private readonly _sheen: SheenThreeShader;
    private readonly _light: HemisphereLight;
    private _debugLights: Group | null = null;

    constructor(scene: Scene) {
        super();
        this._scene = scene;
        this._lampBeam = this._generateLampBeam();
        this._lantern = this._generateLantern();
        this._ghostLights = this._generateGhostLights();
        this._noisyFog = this._generateNoisyFog();
        this._horn = this._generateHorn();
        this._sheen = this._generateSheen();
        this._light = this._generateLight();
    }

    private _generateLampBeam(): LampBeamThreeShader {
        return new LampBeamThreeShader();
    }

    private _generateLantern(): LanternThreeShader {
        return new LanternThreeShader();
    }

    private _generateGhostLights(): GhostLightsThreeShader {
        return new GhostLightsThreeShader();
    }

    private _generateNoisyFog(): NoisyFogThreeShader {
        return new NoisyFogThreeShader(this._lampBeam, this._lantern, this._ghostLights);
    }

    private _generateHorn(): HornThreeShader {
        return new HornThreeShader();
    }

    private _generateSheen(): SheenThreeShader {
        return new SheenThreeShader(this._lampBeam, this._noisyFog);
    }

    private _generateLight(): HemisphereLight {
        const light = new HemisphereLight(
            AtmosphereThreeActor._DEFAULT_SKY_COLOR,
            AtmosphereThreeActor._DEFAULT_GROUND_COLOR,
            this._params.lightIntensity
        );
        this.add(light);
        return light;
    }

    private _generateDebugLights(): Group {
        const debugLights = new Group();
        const hemisphere = new HemisphereLight(
            AtmosphereThreeActor._DEBUG_SKY_COLOR,
            AtmosphereThreeActor._DEBUG_GROUND_COLOR,
            AtmosphereThreeActor._DEBUG_HEMISPHERE_INTENSITY
        );
        const sun = new DirectionalLight(0xffffff, AtmosphereThreeActor._DEBUG_SUN_INTENSITY);
        sun.position.set(
            AtmosphereThreeActor._DEBUG_SUN_POSITION_X,
            AtmosphereThreeActor._DEBUG_SUN_POSITION_Y,
            AtmosphereThreeActor._DEBUG_SUN_POSITION_Z
        );
        debugLights.add(hemisphere, sun);
        debugLights.visible = false;
        this.add(debugLights);
        return debugLights;
    }

    public override init(): void {
        this.reset();
        super.init();
        this._scene.background = this._noisyFog.color;
        this._applyDebugLights();
    }

    public override reset(): void {
        super.reset();
        this._scene.background = null;
        this._scene.fogNode = null;
    }

    private _applyDebugLights(): void {
        const isDebugLightOn = this._debugLights?.visible ?? false;
        this._scene.fogNode = isDebugLightOn ? null : this._noisyFog.node;
    }

    public override update(dt: number): void {
        super.update(dt);
        this._lampBeam.update();
        this._lantern.update();
        this._ghostLights.update();
        this._noisyFog.update(TickerManager.elapsedTime);
        this._light.intensity = this._params.lightIntensity + StormModel.flash * this._params.flashIntensity;
        this._horn.update();
        this._sheen.update();
    }

    public override dispose(): void {
        this._noisyFog.dispose();
        this._lampBeam.dispose();
        this._light.dispose();
        this._debugLights?.traverse((object) => {
            if (object instanceof HemisphereLight || object instanceof DirectionalLight) object.dispose();
        });
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const atmosphereFolder = folder.addFolder({ title: 'Atmosphere', expanded: false });
        super.setupDebug(atmosphereFolder);
        this._debugLights = this._generateDebugLights();
        atmosphereFolder
            .addBinding(this._debugLights, 'visible', { label: 'debugLight' })
            .on('change', () => this._applyDebugLights());
        this._setupSkyLightDebug();
        this._setupLightningDebug();
        this._noisyFog.setupDebug();
        this._lampBeam.setupDebug();
        this._lantern.setupDebug();
        this._ghostLights.setupDebug();
        this._horn.setupDebug();
        this._sheen.setupDebug();
    }

    private _setupSkyLightDebug(): void {
        const skyFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Sky');
        skyFolder.addBinding(this._light, 'color', { label: 'skyColor', color: { type: 'float' } });
        skyFolder.addBinding(this._light, 'groundColor', { label: 'groundColor', color: { type: 'float' } });
        skyFolder.addBinding(this._params, 'lightIntensity', { min: 0, max: 2, step: 0.01 });
    }

    private _setupLightningDebug(): void {
        const lightningFolder = DebugManager.getSectionFolder(DebugSectionId.TYPHOON, 'Lightning');
        lightningFolder.addBinding(this._params, 'flashIntensity', { min: 0, max: 10, step: 0.1 });
    }

    public get lampBeam(): LampBeamThreeShader {
        return this._lampBeam;
    }

    public get lantern(): LanternThreeShader {
        return this._lantern;
    }

    public get ghostLights(): GhostLightsThreeShader {
        return this._ghostLights;
    }

    public get noisyFog(): NoisyFogThreeShader {
        return this._noisyFog;
    }

    public get horn(): HornThreeShader {
        return this._horn;
    }

    public get sheen(): SheenThreeShader {
        return this._sheen;
    }
}

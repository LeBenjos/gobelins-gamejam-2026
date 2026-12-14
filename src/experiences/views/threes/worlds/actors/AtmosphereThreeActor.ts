import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { DirectionalLight, FogExp2, Group, HemisphereLight, type Scene } from 'three';
import type { FolderApi } from 'tweakpane';

export default class AtmosphereThreeActor extends ThreeActorBase {
    private static readonly _DEFAULT_COLOR: number = 0x03060d;
    private static readonly _DEFAULT_FOG_DENSITY: number = 0.04;
    private static readonly _DEFAULT_SKY_COLOR: number = 0x2a3a5c;
    private static readonly _DEFAULT_GROUND_COLOR: number = 0x05080f;
    private static readonly _DEFAULT_LIGHT_INTENSITY: number = 0.08;
    private static readonly _DEBUG_SKY_COLOR: number = 0x9fb4d8;
    private static readonly _DEBUG_GROUND_COLOR: number = 0x1b2638;
    private static readonly _DEBUG_HEMISPHERE_INTENSITY: number = 1.2;
    private static readonly _DEBUG_SUN_INTENSITY: number = 2;
    private static readonly _DEBUG_SUN_POSITION_X: number = 5;
    private static readonly _DEBUG_SUN_POSITION_Y: number = 10;
    private static readonly _DEBUG_SUN_POSITION_Z: number = 3;

    private readonly _scene: Scene;
    private readonly _fog: FogExp2;
    private readonly _light: HemisphereLight;
    private _debugLights: Group | null = null;

    constructor(scene: Scene) {
        super();
        this._scene = scene;
        this._fog = this._generateFog();
        this._light = this._generateLight();
    }

    private _generateFog(): FogExp2 {
        return new FogExp2(AtmosphereThreeActor._DEFAULT_COLOR, AtmosphereThreeActor._DEFAULT_FOG_DENSITY);
    }

    private _generateLight(): HemisphereLight {
        const light = new HemisphereLight(
            AtmosphereThreeActor._DEFAULT_SKY_COLOR,
            AtmosphereThreeActor._DEFAULT_GROUND_COLOR,
            AtmosphereThreeActor._DEFAULT_LIGHT_INTENSITY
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
        this._scene.background = this._fog.color;
        this._applyDebugLights();
    }

    public override reset(): void {
        super.reset();
        this._scene.background = null;
        this._scene.fog = null;
    }

    private _applyDebugLights(): void {
        const isDebugLightOn = this._debugLights?.visible ?? false;
        this._scene.fog = isDebugLightOn ? null : this._fog;
    }

    public override dispose(): void {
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
        atmosphereFolder.addBinding(this._fog, 'color', { color: { type: 'float' } });
        atmosphereFolder.addBinding(this._fog, 'density', { label: 'fogDensity', min: 0, max: 0.2, step: 0.001 });
        atmosphereFolder.addBinding(this._light, 'intensity', { min: 0, max: 2, step: 0.01 });
        atmosphereFolder
            .addBinding(this._debugLights, 'visible', { label: 'debugLight' })
            .on('change', () => this._applyDebugLights());
    }
}

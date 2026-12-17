import { AssetId } from '@/constants/AssetId';
import ThreeAssetManager from '@/managers/threes/ThreeAssetManager';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { DirectionalLight, Vector3, type DataTexture, type Scene } from 'three';
import type { FolderApi } from 'tweakpane';

interface EnvironmentMap {
    intensity: number;
    texture: DataTexture;
}

export default class EnvironmentThreeActor extends ThreeActorBase {
    private static readonly _DEFAULT_ENVIRONMENT_MAP_INTENSITY: number = 1;
    private static readonly _DEFAULT_SUN_LIGHT_COLOR: number = 0xffffff;
    private static readonly _DEFAULT_SUN_LIGHT_INTENSITY: number = 10;
    private static readonly _DEFAULT_SUN_SHADOW_CAMERA_FAR: number = 15;
    private static readonly _DEFAULT_SUN_SHADOW_MAP_SIZE: number = 1024;
    private static readonly _DEFAULT_SUN_SHADOW_NORMAL_BIAS: number = 0.05;
    private static readonly _DEFAULT_SUN_POSITION: Vector3 = new Vector3(0, 2, 1);

    private readonly _scene: Scene;
    private readonly _environmentMap: EnvironmentMap;
    private readonly _sunLight: DirectionalLight;

    constructor(scene: Scene) {
        super();
        this._scene = scene;

        this._environmentMap = this._generateEnvironmentMap();
        this._sunLight = this._generateSunLight();
    }

    private _generateEnvironmentMap(): EnvironmentMap {
        return {
            intensity: EnvironmentThreeActor._DEFAULT_ENVIRONMENT_MAP_INTENSITY,
            texture: ThreeAssetManager.getHDR(AssetId.THREE_HDR_TEMPLATE),
        };
    }

    private _generateSunLight(): DirectionalLight {
        const sunLight = new DirectionalLight(
            EnvironmentThreeActor._DEFAULT_SUN_LIGHT_COLOR,
            EnvironmentThreeActor._DEFAULT_SUN_LIGHT_INTENSITY
        );
        sunLight.castShadow = true;
        sunLight.shadow.camera.far = EnvironmentThreeActor._DEFAULT_SUN_SHADOW_CAMERA_FAR;
        sunLight.shadow.mapSize.set(
            EnvironmentThreeActor._DEFAULT_SUN_SHADOW_MAP_SIZE,
            EnvironmentThreeActor._DEFAULT_SUN_SHADOW_MAP_SIZE
        );
        sunLight.shadow.normalBias = EnvironmentThreeActor._DEFAULT_SUN_SHADOW_NORMAL_BIAS;
        sunLight.position.copy(EnvironmentThreeActor._DEFAULT_SUN_POSITION);
        this.add(sunLight);
        return sunLight;
    }

    public override init(): void {
        this.reset();
        super.init();
        this._scene.environment = this._environmentMap.texture;
        this._scene.environmentIntensity = this._environmentMap.intensity;
    }

    public override reset(): void {
        super.reset();
        this._scene.environment = null;
    }

    public override update(dt: number): void {
        super.update(dt);
    }

    public override dispose(): void {
        this._sunLight.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const environmentFolder = folder.addFolder({ title: 'Environment', expanded: false });
        super.setupDebug(environmentFolder);
        environmentFolder
            .addBinding(this._environmentMap, 'intensity', { min: 0, max: 10, step: 0.01 })
            .on('change', () => {
                this._scene.environmentIntensity = this._environmentMap.intensity;
            });

        const sunLightFolder = environmentFolder.addFolder({ title: 'Sun Light', expanded: false });
        sunLightFolder.addBinding(this._sunLight, 'color', { label: 'color', color: { type: 'float' } });
        sunLightFolder.addBinding(this._sunLight, 'intensity', { min: 0, max: 10, step: 0.01, label: 'intensity' });
        sunLightFolder.addBinding(this._sunLight.position, 'x', { min: -5, max: 5, step: 0.01, label: 'positionX' });
        sunLightFolder.addBinding(this._sunLight.position, 'y', { min: -5, max: 5, step: 0.01, label: 'positionY' });
        sunLightFolder.addBinding(this._sunLight.position, 'z', { min: -5, max: 5, step: 0.01, label: 'positionZ' });
    }
}

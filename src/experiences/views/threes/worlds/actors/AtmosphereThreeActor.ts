import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { HemisphereLight } from 'three';
import type { FolderApi } from 'tweakpane';

export default class AtmosphereThreeActor extends ThreeActorBase {
    private static readonly _DEFAULT_SKY_COLOR: number = 0xffffff;
    private static readonly _DEFAULT_GROUND_COLOR: number = 0x444444;
    private static readonly _DEFAULT_LIGHT_INTENSITY: number = 2;

    private readonly _light: HemisphereLight;

    constructor() {
        super();
        this._light = this._generateLight();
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

    public override dispose(): void {
        this._light.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const atmosphereFolder = folder.addFolder({ title: 'Atmosphere', expanded: false });
        super.setupDebug(atmosphereFolder);
        atmosphereFolder.addBinding(this._light, 'intensity', { min: 0, max: 10, step: 0.01 });
    }
}

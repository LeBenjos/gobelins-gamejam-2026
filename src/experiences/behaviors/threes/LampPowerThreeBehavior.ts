import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import type BeamThreeMaterial from '@/materials/threes/beams/BeamThreeMaterial';
import LampModel from '@/models/LampModel';
import type { MeshStandardMaterial, SpotLight } from 'three';
import type { FolderApi } from 'tweakpane';

interface LampPowerParams {
    maxIntensity: number;
}

export default class LampPowerThreeBehavior extends ThreeBehaviorBase<SpotLight> {
    private readonly _material: MeshStandardMaterial;
    private readonly _beamMaterial: BeamThreeMaterial | null;
    private readonly _beamMaxIntensity: number;
    private readonly _params: LampPowerParams;

    constructor(
        target: SpotLight,
        material: MeshStandardMaterial,
        maxIntensity: number,
        beamMaterial: BeamThreeMaterial | null = null
    ) {
        super(target);
        this._material = material;
        this._beamMaterial = beamMaterial;
        this._beamMaxIntensity = beamMaterial?.intensity.value ?? 0;
        this._params = { maxIntensity };
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._applyPower(0);
    }

    private _applyPower(power: number): void {
        this._target.intensity = power * this._params.maxIntensity;
        this._material.emissiveIntensity = power;
        if (this._beamMaterial) this._beamMaterial.intensity.value = power * this._beamMaxIntensity;
    }

    public override update(dt: number): void {
        super.update(dt);
        this._applyPower(LampModel.power);
    }

    public override setupDebug(folder: FolderApi): void {
        const lampPowerFolder = folder.addFolder({ title: 'Lamp Power Behavior', expanded: false });
        lampPowerFolder.addBinding(this, 'isEnabled');
        lampPowerFolder.addBinding(this._params, 'maxIntensity', { min: 0, max: 1000, step: 1 });
    }
}

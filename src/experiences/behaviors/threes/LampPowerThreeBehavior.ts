import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import type BeamThreeMaterial from '@/materials/threes/beams/BeamThreeMaterial';
import LampModel from '@/models/LampModel';
import type { MeshStandardMaterial, SpotLight } from 'three';
import type { FolderApi } from 'tweakpane';

interface LampPowerParams {
    maxIntensity: number;
    flickerSpeed: number;
    flickerAmount: number;
}

export default class LampPowerThreeBehavior extends ThreeBehaviorBase<SpotLight> {
    private static readonly _FLICKER_SECOND_FREQUENCY_RATIO: number = 0.37;
    private static readonly _FLICKER_SECOND_PHASE: number = 1.3;
    private static readonly _DEFAULT_PARAMS: Omit<LampPowerParams, 'maxIntensity'> = {
        flickerSpeed: 23,
        flickerAmount: 0.5,
    };

    private readonly _material: MeshStandardMaterial;
    private readonly _beamMaterial: BeamThreeMaterial | null;
    private readonly _beamMaxIntensity: number;
    private readonly _params: LampPowerParams;
    private _flickerTime = 0;

    constructor(
        target: SpotLight,
        material: MeshStandardMaterial,
        maxIntensity: number,
        beamMaterial: BeamThreeMaterial | null = null
    ) {
        super(target);
        this._material = material;
        this._beamMaterial = beamMaterial;
        this._beamMaxIntensity = beamMaterial?.uniforms.uIntensity.value ?? 0;
        this._params = { ...LampPowerThreeBehavior._DEFAULT_PARAMS, maxIntensity };
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._flickerTime = 0;
        this._applyPower(0);
    }

    private _applyPower(power: number): void {
        this._target.intensity = power * this._params.maxIntensity;
        this._material.emissiveIntensity = power;
        if (this._beamMaterial) this._beamMaterial.uniforms.uIntensity.value = power * this._beamMaxIntensity;
    }

    private _getFlickeringPower(): number {
        const power = LampModel.power;
        const phase = this._flickerTime * this._params.flickerSpeed;
        const wobble =
            0.5 +
            0.5 *
                Math.sin(phase) *
                Math.sin(
                    phase * LampPowerThreeBehavior._FLICKER_SECOND_FREQUENCY_RATIO +
                        LampPowerThreeBehavior._FLICKER_SECOND_PHASE
                );
        return power * (1 - this._params.flickerAmount * (1 - power) * wobble);
    }

    public override update(dt: number): void {
        this._flickerTime += dt;
        this._applyPower(this._getFlickeringPower());
    }

    public override setupDebug(folder: FolderApi): void {
        const lampPowerFolder = folder.addFolder({ title: 'Lamp Power Behavior', expanded: false });
        lampPowerFolder.addBinding(this, 'isEnabled');
        lampPowerFolder.addBinding(this._params, 'maxIntensity', { min: 0, max: 1000, step: 1 });
        lampPowerFolder.addBinding(this._params, 'flickerSpeed', { min: 1, max: 60, step: 1 });
        lampPowerFolder.addBinding(this._params, 'flickerAmount', { min: 0, max: 1, step: 0.05 });
    }
}

import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import type BeamThreeMaterial from '@/materials/threes/beams/BeamThreeMaterial';
import { ZoneId } from '@/constants/ZoneId';
import LampModel from '@/models/LampModel';
import ZoneModel from '@/models/ZoneModel';
import type { MeshStandardMaterial, SpotLight } from 'three';
import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import type { FolderApi } from 'tweakpane';

interface LampPowerParams {
    maxIntensity: number;
    fogBeamBoost: number;
}

export default class LampPowerThreeBehavior extends ThreeBehaviorBase<SpotLight> {
    private static readonly _DEFAULT_FOG_BEAM_BOOST: number = 0.95;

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
        this._params = { maxIntensity, fogBeamBoost: LampPowerThreeBehavior._DEFAULT_FOG_BEAM_BOOST };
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
        this._target.shadow.autoUpdate = power > 0;
        this._material.emissiveIntensity = power;
        if (!this._beamMaterial) return;
        const fogBoost = 1 + this._params.fogBeamBoost * ZoneModel.getBoatWeight(ZoneId.FOG);
        this._beamMaterial.intensity.value = power * this._beamMaxIntensity * fogBoost;
    }

    public override update(dt: number): void {
        super.update(dt);
        this._applyPower(LampModel.power);
    }

    public override setupDebug(folder: FolderApi): void {
        const lampPowerFolder = folder.addFolder({ title: 'Lamp Power Behavior', expanded: false });
        lampPowerFolder.addBinding(this, 'isEnabled');
        this._setupPowerDebug(DebugManager.getSectionFolder(DebugSectionId.SEA, 'Lamp'));
        this._setupFogBoostDebug(DebugManager.getSectionFolder(DebugSectionId.FOG, 'Lamp'));
    }

    private _setupPowerDebug(folder: FolderApi): void {
        const powerFolder = folder.addFolder({ title: 'Power', expanded: false });
        powerFolder.addBinding(this._params, 'maxIntensity', { min: 0, max: 1000, step: 1 });
    }

    private _setupFogBoostDebug(folder: FolderApi): void {
        const boostFolder = folder.addFolder({ title: 'Beam boost in the fog', expanded: false });
        boostFolder.addBinding(this._params, 'fogBeamBoost', { min: 0, max: 5, step: 0.05 });
    }
}

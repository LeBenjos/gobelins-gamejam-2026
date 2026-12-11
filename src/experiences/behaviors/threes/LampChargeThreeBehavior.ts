import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import GyroDynamoManager from '@/managers/GyroDynamoManager';
import LampModel from '@/models/LampModel';
import type { MeshStandardMaterial, SpotLight } from 'three';
import type { FolderApi } from 'tweakpane';

interface LampChargeParams {
    maxIntensity: number;
    rechargeRate: number;
    drainRate: number;
}

export default class LampChargeThreeBehavior extends ThreeBehaviorBase<SpotLight> {
    private static readonly _DEFAULT_PARAMS: LampChargeParams = {
        maxIntensity: 30,
        rechargeRate: 0.01,
        drainRate: 0.05,
    };

    private readonly _material: MeshStandardMaterial;
    private readonly _params: LampChargeParams = { ...LampChargeThreeBehavior._DEFAULT_PARAMS };

    constructor(target: SpotLight, material: MeshStandardMaterial) {
        super(target);
        this._material = material;
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._target.intensity = 0;
        this._material.emissiveIntensity = 0;
    }

    public override update(dt: number): void {
        const rechargeSpeed = this._params.rechargeRate * Math.abs(GyroDynamoManager.dynamoSpeed);
        LampModel.addCharge((rechargeSpeed - this._params.drainRate) * dt);
        this._target.intensity = LampModel.charge * this._params.maxIntensity;
        this._material.emissiveIntensity = LampModel.charge;
    }

    public override setupDebug(folder: FolderApi): void {
        const lampChargeFolder = folder.addFolder({ title: 'Lamp Charge Behavior', expanded: false });
        lampChargeFolder.addBinding(this, 'isEnabled');
        lampChargeFolder.addBinding(this._params, 'maxIntensity', { min: 0, max: 100, step: 0.1 });
        lampChargeFolder.addBinding(this._params, 'rechargeRate', { min: 0, max: 0.1, step: 0.001 });
        lampChargeFolder.addBinding(this._params, 'drainRate', { min: 0, max: 1, step: 0.01 });
    }
}

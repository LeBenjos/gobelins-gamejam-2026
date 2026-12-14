import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import BoatModel from '@/models/BoatModel';
import LampModel from '@/models/LampModel';
import AngleUtils from '@/utils/AngleUtils';
import type { Object3D, SpotLight } from 'three';

export default class LampAimThreeBehavior extends ThreeBehaviorBase {
    private readonly _light: SpotLight;

    constructor(target: Object3D, light: SpotLight) {
        super(target);
        this._light = light;
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._target.rotation.y = 0;
    }

    public override update(): void {
        this._target.rotation.y = AngleUtils.Wrap(LampModel.angle - BoatModel.heading);
        this._light.target.position.set(0, -this._target.position.y, LampModel.distance);
        this._light.angle = LampModel.coneAngle;
        this._light.distance = LampModel.range;
    }
}

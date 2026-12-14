import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import BoatModel from '@/models/BoatModel';
import LampModel from '@/models/LampModel';
import AngleUtils from '@/utils/AngleUtils';
import type { Mesh, Object3D, SpotLight } from 'three';

export default class LampAimThreeBehavior extends ThreeBehaviorBase {
    private static readonly _LIGHT_CUTOFF_FACTOR: number = 1.25;

    private readonly _light: SpotLight;
    private readonly _beam: Mesh;

    constructor(target: Object3D, light: SpotLight, beam: Mesh) {
        super(target);
        this._light = light;
        this._beam = beam;
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._target.rotation.y = 0;
    }

    private _updateBeam(): void {
        const radius = Math.tan(LampModel.coneAngle) * LampModel.reach;
        this._beam.rotation.x = Math.atan2(this._target.position.y, LampModel.distance);
        this._beam.scale.set(radius, radius, LampModel.reach);
    }

    public override update(): void {
        this._target.rotation.y = AngleUtils.Wrap(LampModel.angle - BoatModel.heading);
        this._light.target.position.set(0, -this._target.position.y, LampModel.distance);
        this._light.angle = LampModel.coneAngle;
        this._light.distance = LampModel.reach * LampAimThreeBehavior._LIGHT_CUTOFF_FACTOR;
        this._updateBeam();
    }
}

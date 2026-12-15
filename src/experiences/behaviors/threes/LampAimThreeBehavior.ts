import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import LampModel from '@/models/LampModel';
import { Quaternion, Vector3, type Mesh, type Object3D, type SpotLight } from 'three';

export default class LampAimThreeBehavior extends ThreeBehaviorBase {
    private static readonly _LIGHT_CUTOFF_FACTOR: number = 1.5;
    private static readonly _LIGHT_CONE_MARGIN: number = 1.1;
    private static readonly _UP: Vector3 = new Vector3(0, 1, 0);

    private readonly _light: SpotLight;
    private readonly _beam: Mesh;
    private readonly _parentQuaternion = new Quaternion();
    private readonly _aimQuaternion = new Quaternion();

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
        this._target.quaternion.identity();
    }

    private _aimLevel(): void {
        const parent = this._target.parent;
        if (!parent) throw new Error('[LampAimThreeBehavior]: the lamp head needs a parent to stay level against');
        parent.getWorldQuaternion(this._parentQuaternion).invert();
        this._aimQuaternion.setFromAxisAngle(LampAimThreeBehavior._UP, LampModel.angle);
        this._target.quaternion.multiplyQuaternions(this._parentQuaternion, this._aimQuaternion);
    }

    private _updateBeam(): void {
        const radius = Math.tan(LampModel.coneAngle) * LampModel.reach;
        this._beam.rotation.x = Math.atan2(this._target.position.y, LampModel.distance);
        this._beam.scale.set(radius, radius, LampModel.reach);
    }

    public override update(): void {
        this._aimLevel();
        this._light.target.position.set(0, -this._target.position.y, LampModel.distance);
        this._light.angle = Math.atan(Math.tan(LampModel.spillAngle) * LampAimThreeBehavior._LIGHT_CONE_MARGIN);
        this._light.distance = LampModel.reach * LampAimThreeBehavior._LIGHT_CUTOFF_FACTOR;
        this._updateBeam();
    }
}

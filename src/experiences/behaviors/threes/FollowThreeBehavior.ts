import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import { Vector3, type Object3D } from 'three';

export default class FollowThreeBehavior extends ThreeBehaviorBase {
    private readonly _followed: Object3D;
    private readonly _offset: Vector3;
    private readonly _followPosition = new Vector3();

    constructor(target: Object3D, followed: Object3D, offset: Vector3) {
        super(target);
        this._followed = followed;
        this._offset = offset;
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._follow();
    }

    private _follow(): void {
        this._followed.getWorldPosition(this._followPosition).add(this._offset);
        this._target.parent?.worldToLocal(this._followPosition);
        this._target.position.copy(this._followPosition);
    }

    public override update(): void {
        this._follow();
    }
}

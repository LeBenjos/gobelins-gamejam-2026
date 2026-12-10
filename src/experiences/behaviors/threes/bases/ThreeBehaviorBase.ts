import BehaviorBase from '@/behaviors/bases/BehaviorBase';
import type { Object3D } from 'three';

export default abstract class ThreeBehaviorBase<T extends Object3D = Object3D> extends BehaviorBase {
    protected readonly _target: T;

    constructor(target: T) {
        super();
        this._target = target;
    }
}

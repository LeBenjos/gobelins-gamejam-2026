import type BehaviorBase from '@/behaviors/bases/BehaviorBase';
import { Object3D } from 'three';
import type { FolderApi } from 'tweakpane';

export default abstract class ThreeActorBase extends Object3D {
    private readonly _behaviors: BehaviorBase[] = [];

    constructor() {
        super();
    }

    public init(): void {
        this.reset();
        for (const behavior of this._behaviors) behavior.init();
    }

    public reset(): void {
        for (const behavior of this._behaviors) behavior.reset();
    }

    protected _addBehavior<T extends BehaviorBase>(behavior: T): T {
        this._behaviors.push(behavior);
        return behavior;
    }

    public update(dt: number): void {
        for (const behavior of this._behaviors) {
            if (behavior.isEnabled) behavior.update(dt);
        }
    }

    public override dispose(): void {
        for (const behavior of this._behaviors) behavior.dispose();
        super.dispose();
    }

    public setupDebug(folder: FolderApi): void {
        for (const behavior of this._behaviors) behavior.setupDebug(folder);
    }
}

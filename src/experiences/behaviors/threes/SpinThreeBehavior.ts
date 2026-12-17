import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import type { Object3D } from 'three';
import type { FolderApi } from 'tweakpane';

interface SpinParams {
    turnDuration: number;
}

export default class SpinThreeBehavior extends ThreeBehaviorBase {
    private readonly _params: SpinParams;

    constructor(target: Object3D, turnDuration: number) {
        super(target);
        this._params = { turnDuration };
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._target.rotation.y = 0;
    }

    public override update(dt: number): void {
        this._target.rotation.y =
            (this._target.rotation.y + (dt / this._params.turnDuration) * Math.PI * 2) % (Math.PI * 2);
    }

    public override setupDebug(folder: FolderApi): void {
        const spinFolder = folder.addFolder({ title: 'Spin Behavior', expanded: false });
        spinFolder.addBinding(this, 'isEnabled');
    }

    public setupTurnDebug(folder: FolderApi): void {
        folder.addBinding(this._params, 'turnDuration', { min: 1, max: 60, step: 0.5 });
    }
}

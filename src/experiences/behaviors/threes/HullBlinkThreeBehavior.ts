import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import HullModel from '@/models/HullModel';
import type { FolderApi } from 'tweakpane';

interface HullBlinkParams {
    frequency: number;
}

export default class HullBlinkThreeBehavior extends ThreeBehaviorBase {
    private static readonly _DEFAULT_PARAMS: HullBlinkParams = {
        frequency: 8,
    };

    private readonly _params: HullBlinkParams = { ...HullBlinkThreeBehavior._DEFAULT_PARAMS };

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._target.visible = true;
    }

    public override update(): void {
        const phase = HullModel.invincibilityTime * this._params.frequency * Math.PI * 2;
        this._target.visible = !HullModel.isInvincible || Math.sin(phase) >= 0;
    }

    public override setupDebug(folder: FolderApi): void {
        const hullBlinkFolder = folder.addFolder({ title: 'Hull Blink Behavior', expanded: false });
        hullBlinkFolder.addBinding(this, 'isEnabled');
        hullBlinkFolder.addBinding(this._params, 'frequency', { min: 1, max: 30, step: 0.5 });
    }
}

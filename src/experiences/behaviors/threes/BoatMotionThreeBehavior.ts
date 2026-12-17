import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import BoatModel from '@/models/BoatModel';
import { MathUtils } from 'three';
import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import type { FolderApi } from 'tweakpane';

interface BoatMotionParams {
    rollPerAngularSpeed: number;
    rollResponse: number;
}

export default class BoatMotionThreeBehavior extends ThreeBehaviorBase {
    private static readonly _DEFAULT_PARAMS: BoatMotionParams = {
        rollPerAngularSpeed: 0.15,
        rollResponse: 8,
    };

    private readonly _params: BoatMotionParams = { ...BoatMotionThreeBehavior._DEFAULT_PARAMS };
    private _roll = 0;

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._roll = 0;
        this._place();
    }

    private _place(): void {
        this._target.position.set(BoatModel.x, 0, BoatModel.z);
        this._target.rotation.set(0, BoatModel.heading, this._roll);
    }

    public override update(dt: number): void {
        const targetRoll = -BoatModel.angularVelocity * this._params.rollPerAngularSpeed;
        this._roll = MathUtils.damp(this._roll, targetRoll, this._params.rollResponse, dt);
        this._place();
    }

    public override setupDebug(folder: FolderApi): void {
        const boatMotionFolder = folder.addFolder({ title: 'Boat Motion Behavior', expanded: false });
        boatMotionFolder.addBinding(this, 'isEnabled');
        this._setupRollDebug(DebugManager.getSectionFolder(DebugSectionId.SEA, 'Boat'));
    }

    private _setupRollDebug(folder: FolderApi): void {
        const rollFolder = folder.addFolder({ title: 'Roll in turns', expanded: false });
        rollFolder.addBinding(this._params, 'rollPerAngularSpeed', { min: -0.5, max: 0.5, step: 0.01 });
        rollFolder.addBinding(this._params, 'rollResponse', { min: 1, max: 30, step: 0.5 });
    }
}

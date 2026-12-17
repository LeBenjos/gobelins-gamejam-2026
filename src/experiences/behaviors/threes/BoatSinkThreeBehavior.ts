import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import BoatModel from '@/models/BoatModel';
import TyphoonModel from '@/models/TyphoonModel';
import { MathUtils } from 'three';
import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import type { FolderApi } from 'tweakpane';

interface BoatSinkParams {
    settleDepth: number;
    depth: number;
    roll: number;
    rollEnd: number;
    whirlpoolTurns: number;
}

export default class BoatSinkThreeBehavior extends ThreeBehaviorBase {
    private static readonly _DEFAULT_PARAMS: BoatSinkParams = {
        settleDepth: 0.25,
        depth: 2.5,
        roll: 12,
        rollEnd: 0.35,
        whirlpoolTurns: -3,
    };

    private readonly _params: BoatSinkParams = { ...BoatSinkThreeBehavior._DEFAULT_PARAMS };

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._target.position.y = 0;
        this._target.rotation.set(0, 0, 0);
    }

    public override update(dt: number): void {
        super.update(dt);
        const { settleDepth, depth, roll, rollEnd, whirlpoolTurns } = this._params;
        const progress = BoatModel.sinkProgress;
        const settle = 1 - (1 - MathUtils.clamp(progress / BoatModel.snapProgress, 0, 1)) ** 2;
        this._target.position.y = -(settleDepth * settle + depth * progress ** 3);
        this._target.rotation.z = roll * MathUtils.DEG2RAD * MathUtils.smoothstep(progress, 0, rollEnd);
        this._target.rotation.y = TyphoonModel.hasSwallowedBoat ? whirlpoolTurns * Math.PI * 2 * progress ** 2 : 0;
    }

    public override setupDebug(folder: FolderApi): void {
        const sinkFolder = folder.addFolder({ title: 'Boat Sink Behavior', expanded: false });
        sinkFolder.addBinding(this, 'isEnabled');
        this._setupSinkDebug(DebugManager.getSectionFolder(DebugSectionId.SHIPWRECK, 'Boat breaking'));
    }

    private _setupSinkDebug(folder: FolderApi): void {
        const sinkFolder = folder.addFolder({ title: 'Sinking', expanded: false });
        sinkFolder.addBinding(this._params, 'depth', { min: 0, max: 15, step: 0.1 });
        sinkFolder.addBinding(this._params, 'roll', { min: -90, max: 90, step: 1 });
        sinkFolder.addBinding(this._params, 'whirlpoolTurns', { min: -10, max: 10, step: 0.5 });
        const detailsFolder = sinkFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'settleDepth', { min: 0, max: 2, step: 0.05 });
        detailsFolder.addBinding(this._params, 'rollEnd', { min: 0.05, max: 1, step: 0.05 });
    }
}

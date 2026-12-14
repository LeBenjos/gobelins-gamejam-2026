import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import GyroDynamoManager from '@/managers/GyroDynamoManager';
import { MathUtils, type EulerOrder } from 'three';
import type { FolderApi } from 'tweakpane';

interface GyroOrientationParams {
    maxYaw: number;
    minPitch: number;
    maxPitch: number;
    maxRoll: number;
}

export default class GyroOrientationThreeBehavior extends ThreeBehaviorBase {
    private static readonly _EULER_ORDER: EulerOrder = 'YXZ';
    private static readonly _DEFAULT_PARAMS: GyroOrientationParams = {
        maxYaw: 90,
        minPitch: -45,
        maxPitch: 45,
        maxRoll: 90,
    };

    private readonly _params: GyroOrientationParams = { ...GyroOrientationThreeBehavior._DEFAULT_PARAMS };

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._target.rotation.set(0, 0, 0, GyroOrientationThreeBehavior._EULER_ORDER);
    }

    public override update(): void {
        const maxYaw = MathUtils.degToRad(this._params.maxYaw);
        const yaw = MathUtils.clamp(GyroDynamoManager.yaw, -maxYaw, maxYaw);
        const pitch = MathUtils.clamp(
            GyroDynamoManager.pitch,
            MathUtils.degToRad(this._params.minPitch),
            MathUtils.degToRad(this._params.maxPitch)
        );
        const maxRoll = MathUtils.degToRad(this._params.maxRoll);
        const roll = MathUtils.clamp(GyroDynamoManager.roll, -maxRoll, maxRoll);
        this._target.rotation.set(pitch, yaw, roll, GyroOrientationThreeBehavior._EULER_ORDER);
    }

    public override setupDebug(folder: FolderApi): void {
        const gyroOrientationFolder = folder.addFolder({ title: 'Gyro Orientation Behavior', expanded: false });
        gyroOrientationFolder.addBinding(this, 'isEnabled');
        gyroOrientationFolder.addBinding(this._params, 'maxYaw', { min: 0, max: 180, step: 1 });
        gyroOrientationFolder.addBinding(this._params, 'minPitch', { min: -90, max: 0, step: 1 });
        gyroOrientationFolder.addBinding(this._params, 'maxPitch', { min: 0, max: 90, step: 1 });
        gyroOrientationFolder.addBinding(this._params, 'maxRoll', { min: 0, max: 180, step: 1 });
    }
}

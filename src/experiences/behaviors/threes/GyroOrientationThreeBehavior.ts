import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import GyroDynamoManager from '@/managers/GyroDynamoManager';

export default class GyroOrientationThreeBehavior extends ThreeBehaviorBase {
    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._target.quaternion.identity();
    }

    public override update(): void {
        this._target.quaternion.copy(GyroDynamoManager.orientation);
    }
}

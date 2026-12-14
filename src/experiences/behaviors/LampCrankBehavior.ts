import BehaviorBase from '@/behaviors/bases/BehaviorBase';
import GyroDynamoManager from '@/managers/GyroDynamoManager';
import LampModel from '@/models/LampModel';

export default class LampCrankBehavior extends BehaviorBase {
    public override update(dt: number): void {
        LampModel.updateCharge(dt, GyroDynamoManager.dynamoSpeed);
    }
}

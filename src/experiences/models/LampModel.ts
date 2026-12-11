import { MathUtils } from 'three';

class LampModel {
    private static readonly _DEFAULT_CHARGE: number = 1;

    private _charge = LampModel._DEFAULT_CHARGE;

    public addCharge(amount: number): void {
        this._charge = MathUtils.clamp(this._charge + amount, 0, 1);
    }

    public get charge(): number {
        return this._charge;
    }
}

export default new LampModel();

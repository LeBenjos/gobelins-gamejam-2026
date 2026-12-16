import BoatModel from '@/models/BoatModel';
import { Action } from '@benjos/cookware';
import type { FolderApi } from 'tweakpane';

interface LighthouseParams {
    hitboxRadius: number;
}

class LighthouseModel {
    private static readonly _X: number = 0;
    private static readonly _Z: number = 0;
    private static readonly _LIGHT_HEIGHT: number = 25;
    private static readonly _DEFAULT_PARAMS: LighthouseParams = {
        hitboxRadius: 13.7,
    };

    private readonly _params: LighthouseParams = { ...LighthouseModel._DEFAULT_PARAMS };
    private _isReached = false;
    public readonly onReach = new Action();

    public reset(): void {
        this._isReached = false;
    }

    private _isTouchingBoat(): boolean {
        const reach = BoatModel.hitboxRadius + this._params.hitboxRadius;
        for (let index = 0; index < BoatModel.hitboxCircleCount; index++) {
            const deltaX = BoatModel.getHitboxCircleX(index) - LighthouseModel._X;
            const deltaZ = BoatModel.getHitboxCircleZ(index) - LighthouseModel._Z;
            if (deltaX * deltaX + deltaZ * deltaZ < reach * reach) return true;
        }
        return false;
    }

    public update(): void {
        if (this._isReached || !this._isTouchingBoat()) return;
        this._isReached = true;
        this.onReach.execute();
    }

    public setupDebug(folder: FolderApi): void {
        const lighthouseFolder = folder.addFolder({ title: 'Lighthouse Model', expanded: false });
        lighthouseFolder.addBinding(this._params, 'hitboxRadius', { min: 0.5, max: 20, step: 0.1 });
    }

    public get x(): number {
        return LighthouseModel._X;
    }

    public get z(): number {
        return LighthouseModel._Z;
    }

    public get lightHeight(): number {
        return LighthouseModel._LIGHT_HEIGHT;
    }

    public get hitboxRadius(): number {
        return this._params.hitboxRadius;
    }
}

export default new LighthouseModel();

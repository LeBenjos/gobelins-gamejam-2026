import BoatModel from '@/models/BoatModel';
import type { FolderApi } from 'tweakpane';

interface LevelParams {
    width: number;
    wallPush: number;
    wallBounce: number;
}

class LevelModel {
    private static readonly _DEFAULT_PARAMS: LevelParams = {
        width: 60,
        wallPush: 0.3,
        wallBounce: 0.2,
    };

    private readonly _params: LevelParams = { ...LevelModel._DEFAULT_PARAMS };

    private _collideWalls(): void {
        const halfWidth = this._params.width / 2;
        const radius = BoatModel.hitboxRadius;
        let correction = 0;
        for (let index = 0; index < BoatModel.hitboxCircleCount; index++) {
            const x = BoatModel.getHitboxCircleX(index);
            const leftDepth = -halfWidth - (x - radius);
            const rightDepth = x + radius - halfWidth;
            if (leftDepth > 0 && leftDepth > correction) correction = leftDepth;
            if (rightDepth > 0 && -rightDepth < correction) correction = -rightDepth;
        }
        if (correction === 0) return;
        BoatModel.bounce(
            Math.sign(correction),
            0,
            Math.abs(correction) * this._params.wallPush,
            this._params.wallBounce
        );
    }

    public update(): void {
        this._collideWalls();
    }

    public setupDebug(folder: FolderApi): void {
        const levelFolder = folder.addFolder({ title: 'Level Model', expanded: false });
        levelFolder.addBinding(this._params, 'width', { min: 10, max: 200, step: 1 });
        levelFolder.addBinding(this._params, 'wallPush', { min: 0, max: 1, step: 0.01 });
        levelFolder.addBinding(this._params, 'wallBounce', { min: 0, max: 1, step: 0.01 });
    }

    public get width(): number {
        return this._params.width;
    }
}

export default new LevelModel();

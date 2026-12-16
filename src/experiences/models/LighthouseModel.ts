import BoatModel from '@/models/BoatModel';
import { Action } from '@benjos/cookware';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

interface LighthouseParams {
    hitboxRadius: number;
    minGlitchDelay: number;
    maxGlitchDelay: number;
}

class LighthouseModel {
    private static readonly _X: number = 0;
    private static readonly _Z: number = 0;
    private static readonly _LIGHT_HEIGHT: number = 25;
    private static readonly _GLITCH_PATTERN: readonly number[] = [0.07, 0.05, 0.04, 0.06, 0.16];
    private static readonly _GLITCH_DURATION: number = LighthouseModel._GLITCH_PATTERN.reduce(
        (sum, duration) => sum + duration,
        0
    );
    private static readonly _DEFAULT_PARAMS: LighthouseParams = {
        hitboxRadius: 13.7,
        minGlitchDelay: 3,
        maxGlitchDelay: 8,
    };

    private readonly _params: LighthouseParams = { ...LighthouseModel._DEFAULT_PARAMS };
    private _isReached = false;
    private _glitchDelay = 0;
    private _glitchTime = -1;
    public readonly onReach = new Action();

    public reset(): void {
        this._isReached = false;
        this._glitchTime = -1;
        this._glitchDelay = this._getGlitchDelay();
    }

    private _getGlitchDelay(): number {
        return MathUtils.randFloat(this._params.minGlitchDelay, this._params.maxGlitchDelay);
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

    public updateGlitch(dt: number): void {
        if (this._glitchTime < 0) {
            this._glitchDelay -= dt;
            if (this._glitchDelay <= 0) this._glitchTime = 0;
            return;
        }
        this._glitchTime += dt;
        if (this._glitchTime < LighthouseModel._GLITCH_DURATION) return;
        this._glitchTime = -1;
        this._glitchDelay = this._getGlitchDelay();
    }

    public setupDebug(folder: FolderApi): void {
        const lighthouseFolder = folder.addFolder({ title: 'Lighthouse Model', expanded: false });
        lighthouseFolder.addBinding(this._params, 'hitboxRadius', { min: 0.5, max: 20, step: 0.1 });
        lighthouseFolder.addBinding(this._params, 'minGlitchDelay', { min: 0.2, max: 20, step: 0.1 });
        lighthouseFolder.addBinding(this._params, 'maxGlitchDelay', { min: 0.2, max: 20, step: 0.1 });
        lighthouseFolder.addButton({ title: 'glitch' }).on('click', () => {
            this._glitchTime = 0;
        });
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

    public get isGlitching(): boolean {
        if (this._glitchTime < 0) return false;
        const pattern = LighthouseModel._GLITCH_PATTERN;
        let end = 0;
        for (let index = 0; index < pattern.length; index++) {
            end += pattern[index] ?? 0;
            if (this._glitchTime < end) return index % 2 === 0;
        }
        return false;
    }
}

export default new LighthouseModel();

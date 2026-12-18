import BoatModel from '@/models/BoatModel';
import { Action } from '@benjos/cookware';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

interface LighthouseParams {
    approachRadius: number;
    relightDelay: number;
    relightDuration: number;
    hitboxRadius: number;
    arrivalMargin: number;
    dockingClearance: number;
    minGlitchDelay: number;
    maxGlitchDelay: number;
    minLightDelay: number;
    maxLightDelay: number;
    lightDuration: number;
    lightFade: number;
}

class LighthouseModel {
    private static readonly _X: number = 0;
    private static readonly _Z: number = 0;
    private static readonly _LIGHT_HEIGHT: number = 25;
    private static readonly _LIGHT_OFFSET_X: number = 6.3;
    private static readonly _LIGHT_OFFSET_Z: number = -0.55;
    private static readonly _GLITCH_PATTERN: readonly number[] = [0.07, 0.05, 0.04, 0.06, 0.16];
    private static readonly _GLITCH_DURATION: number = LighthouseModel._GLITCH_PATTERN.reduce(
        (sum, duration) => sum + duration,
        0
    );
    private static readonly _DEFAULT_PARAMS: LighthouseParams = {
        approachRadius: 50,
        relightDelay: 2.5,
        relightDuration: 3,
        hitboxRadius: 13.7,
        arrivalMargin: 8,
        dockingClearance: 2,
        minGlitchDelay: 3,
        maxGlitchDelay: 8,
        minLightDelay: 10,
        maxLightDelay: 20,
        lightDuration: 1,
        lightFade: 0.15,
    };

    private readonly _params: LighthouseParams = { ...LighthouseModel._DEFAULT_PARAMS };
    private _isApproached = false;
    private _isReached = false;
    private _glitchDelay = 0;
    private _glitchTime = -1;
    private _lightDelay = 0;
    private _lightTime = -1;
    public readonly onApproach = new Action();
    public readonly onReach = new Action();

    public reset(): void {
        this._isApproached = false;
        this._isReached = false;
        this._glitchTime = -1;
        this._glitchDelay = this._getGlitchDelay();
        this._lightTime = -1;
        this._lightDelay = this._getLightDelay();
    }

    private _getLightDelay(): number {
        return MathUtils.randFloat(this._params.minLightDelay, this._params.maxLightDelay);
    }

    private _getGlitchDelay(): number {
        return MathUtils.randFloat(this._params.minGlitchDelay, this._params.maxGlitchDelay);
    }

    private _isBoatArriving(): boolean {
        const reach = BoatModel.hitboxRadius + this._params.hitboxRadius + this._params.arrivalMargin;
        for (let index = 0; index < BoatModel.hitboxCircleCount; index++) {
            const deltaX = BoatModel.getHitboxCircleX(index) - LighthouseModel._X;
            const deltaZ = BoatModel.getHitboxCircleZ(index) - LighthouseModel._Z;
            if (deltaX * deltaX + deltaZ * deltaZ < reach * reach) return true;
        }
        return false;
    }

    public update(): void {
        if (this._isApproached) this._updateReach();
        else this._updateApproach();
    }

    private _updateApproach(): void {
        const distance = Math.hypot(BoatModel.x - LighthouseModel._X, BoatModel.z - LighthouseModel._Z);
        if (distance > this._params.approachRadius) return;
        this._isApproached = true;
        this.onApproach.execute();
    }

    private _updateReach(): void {
        if (this._isReached || !this._isBoatArriving()) return;
        this._isReached = true;
        BoatModel.startDocking(this._params.arrivalMargin - this._params.dockingClearance);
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

    public updateLight(dt: number): void {
        if (this._lightTime < 0) {
            this._lightDelay -= dt;
            if (this._lightDelay <= 0) this._lightTime = 0;
            return;
        }
        this._lightTime += dt;
        if (this._lightTime < this._params.lightDuration) return;
        this._lightTime = -1;
        this._lightDelay = this._getLightDelay();
    }

    public setupDebug(folder: FolderApi): void {
        const lighthouseFolder = folder.addFolder({ title: 'Lighthouse Model', expanded: false });
        lighthouseFolder.addBinding(this._params, 'approachRadius', { min: 20, max: 150, step: 1 });
        lighthouseFolder.addBinding(this._params, 'relightDelay', { min: 0, max: 10, step: 0.1 });
        lighthouseFolder.addBinding(this._params, 'relightDuration', { min: 0, max: 10, step: 0.1 });
        lighthouseFolder.addBinding(this._params, 'hitboxRadius', { min: 0.5, max: 20, step: 0.1 });
        lighthouseFolder.addBinding(this._params, 'arrivalMargin', { min: 0, max: 30, step: 0.5 });
        lighthouseFolder.addBinding(this._params, 'dockingClearance', { min: 0, max: 10, step: 0.1 });
        lighthouseFolder.addBinding(this._params, 'minGlitchDelay', { min: 0.2, max: 20, step: 0.1 });
        lighthouseFolder.addBinding(this._params, 'maxGlitchDelay', { min: 0.2, max: 20, step: 0.1 });
        lighthouseFolder.addButton({ title: 'glitch' }).on('click', () => {
            this._glitchTime = 0;
        });
        lighthouseFolder.addBinding(this._params, 'minLightDelay', { min: 0.5, max: 60, step: 0.5 });
        lighthouseFolder.addBinding(this._params, 'maxLightDelay', { min: 0.5, max: 60, step: 0.5 });
        lighthouseFolder.addBinding(this._params, 'lightDuration', { min: 0.1, max: 10, step: 0.05 });
        lighthouseFolder.addBinding(this._params, 'lightFade', { min: 0, max: 1, step: 0.01 });
        lighthouseFolder.addButton({ title: 'light' }).on('click', () => {
            this._lightTime = 0;
        });
    }

    public get x(): number {
        return LighthouseModel._X;
    }

    public get z(): number {
        return LighthouseModel._Z;
    }

    public get approachRadius(): number {
        return this._params.approachRadius;
    }

    public get relightDelay(): number {
        return this._params.relightDelay;
    }

    public get relightDuration(): number {
        return this._params.relightDuration;
    }

    public get lightX(): number {
        return LighthouseModel._X + LighthouseModel._LIGHT_OFFSET_X;
    }

    public get lightZ(): number {
        return LighthouseModel._Z + LighthouseModel._LIGHT_OFFSET_Z;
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

    public get lightPower(): number {
        if (this._lightTime < 0) return 0;
        const { lightDuration, lightFade } = this._params;
        if (lightFade <= 0) return 1;
        const fadeIn = this._lightTime / lightFade;
        const fadeOut = (lightDuration - this._lightTime) / lightFade;
        return MathUtils.clamp(Math.min(fadeIn, fadeOut), 0, 1);
    }
}

export default new LighthouseModel();

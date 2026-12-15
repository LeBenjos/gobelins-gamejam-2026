import BoatModel from '@/models/BoatModel';
import { Action } from '@benjos/cookware';
import type { FolderApi } from 'tweakpane';

interface HornParams {
    cooldown: number;
    range: number;
    waveSpeed: number;
    revealDuration: number;
}

class HornModel {
    private static readonly _DEFAULT_PARAMS: HornParams = {
        cooldown: 30,
        range: 160,
        waveSpeed: 100,
        revealDuration: 4,
    };

    private readonly _params: HornParams = { ...HornModel._DEFAULT_PARAMS };
    private _cooldownTime = 0;
    private _soundTime = 0;
    private _isSounding = false;
    private _originX = 0;
    private _originZ = 0;
    public readonly onSound = new Action();

    public reset(): void {
        this._cooldownTime = 0;
        this._soundTime = 0;
        this._isSounding = false;
    }

    public sound(): void {
        if (this._cooldownTime > 0) return;
        this._originX = BoatModel.x;
        this._originZ = BoatModel.z;
        this._soundTime = 0;
        this._isSounding = true;
        this._cooldownTime = this._params.cooldown;
        this.onSound.execute();
    }

    private _getSweepDuration(): number {
        return this._params.range / this._params.waveSpeed;
    }

    public update(dt: number): void {
        this._cooldownTime = Math.max(0, this._cooldownTime - dt);
        if (!this._isSounding) return;
        this._soundTime += dt;
        if (this._soundTime >= this._getSweepDuration() + this._params.revealDuration) this._isSounding = false;
    }

    public setupDebug(folder: FolderApi): void {
        const hornFolder = folder.addFolder({ title: 'Horn Model', expanded: false });
        hornFolder.addBinding(this._params, 'cooldown', { min: 1, max: 90, step: 1 });
        hornFolder.addBinding(this._params, 'range', { min: 20, max: 500, step: 5 });
        hornFolder.addBinding(this._params, 'waveSpeed', { min: 10, max: 400, step: 5 });
        hornFolder.addBinding(this._params, 'revealDuration', { min: 0.5, max: 15, step: 0.5 });
    }

    public get readiness(): number {
        return 1 - this._cooldownTime / this._params.cooldown;
    }

    public get isReady(): boolean {
        return this._cooldownTime === 0;
    }

    public get isSounding(): boolean {
        return this._isSounding;
    }

    public get originX(): number {
        return this._originX;
    }

    public get originZ(): number {
        return this._originZ;
    }

    public get range(): number {
        return this._params.range;
    }

    public get waveRadius(): number {
        return Math.min(this._params.range, this._soundTime * this._params.waveSpeed);
    }

    public get reveal(): number {
        if (!this._isSounding) return 0;
        const fadeTime = this._soundTime - this._getSweepDuration();
        return fadeTime <= 0 ? 1 : 1 - fadeTime / this._params.revealDuration;
    }
}

export default new HornModel();

import { Action } from '@benjos/cookware';
import type { FolderApi } from 'tweakpane';

interface HullParams {
    points: number;
    criticalPoints: number;
    invincibilityDuration: number;
}

class HullModel {
    private static readonly _DEFAULT_PARAMS: HullParams = {
        points: 5,
        criticalPoints: 2,
        invincibilityDuration: 1.5,
    };

    private readonly _params: HullParams = { ...HullModel._DEFAULT_PARAMS };
    private _points = HullModel._DEFAULT_PARAMS.points;
    private _invincibilityTime = 0;
    private _isProtected = false;
    public readonly onHit = new Action<[number]>();
    public readonly onBreak = new Action();

    public reset(): void {
        this._points = this._params.points;
        this._invincibilityTime = 0;
        this._isProtected = false;
    }

    public hit(): boolean {
        if (this.isBroken || this.isInvincible || this._isProtected) return false;
        this._points--;
        this.onHit.execute(this._points);
        if (this._points > 0) {
            this._invincibilityTime = this._params.invincibilityDuration;
        } else {
            this.onBreak.execute();
        }
        return true;
    }

    public protect(): void {
        this._isProtected = true;
    }

    public wreck(): void {
        if (this.isBroken) return;
        while (this._points > 0) {
            this._points--;
            this.onHit.execute(this._points);
        }
        this.onBreak.execute();
    }

    public update(dt: number): void {
        this._invincibilityTime = Math.max(0, this._invincibilityTime - dt);
    }

    public setupDebug(folder: FolderApi): void {
        const hullFolder = folder.addFolder({ title: 'Hull Model', expanded: false });
        hullFolder.addBinding(this, 'points', { readonly: true, format: (value: number) => value.toFixed(0) });
        hullFolder.addBinding(this._params, 'points', { label: 'maxPoints', min: 1, max: 10, step: 1 });
        hullFolder.addBinding(this._params, 'criticalPoints', { min: 0, max: 10, step: 1 });
        hullFolder.addBinding(this._params, 'invincibilityDuration', { min: 0, max: 5, step: 0.1 });
    }

    public get points(): number {
        return this._points;
    }

    public get maxPoints(): number {
        return this._params.points;
    }

    public get wear(): number {
        const lostPoints = this.maxPoints - this._points;
        return Math.min(lostPoints / Math.max(this.maxPoints - 1, 1), 1);
    }

    public get isInvincible(): boolean {
        return this._invincibilityTime > 0;
    }

    public get isCritical(): boolean {
        return !this.isBroken && this._points <= this._params.criticalPoints;
    }

    public get isBroken(): boolean {
        return this._points <= 0;
    }
}

export default new HullModel();

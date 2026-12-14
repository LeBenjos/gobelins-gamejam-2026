import BoatModel from '@/models/BoatModel';
import AngleUtils from '@/utils/AngleUtils';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

interface LampParams {
    pivotForward: number;
    minTargetDistance: number;
    maxTargetDistance: number;
    maxAngleFromHeading: number;
    minPitch: number;
    maxPitch: number;
    turnRate: number;
    distanceResponse: number;
    nearSpotRadius: number;
    farSpotRadius: number;
    falloff: number;
    drainRate: number;
    rechargeRate: number;
    lowCharge: number;
}

class LampModel {
    private static readonly _FULL_CHARGE: number = 1;
    private static readonly _DEFAULT_PARAMS: LampParams = {
        pivotForward: 0.52,
        minTargetDistance: 5,
        maxTargetDistance: 50,
        maxAngleFromHeading: 100,
        minPitch: -30,
        maxPitch: 30,
        turnRate: 120,
        distanceResponse: 6,
        nearSpotRadius: 6,
        farSpotRadius: 6,
        falloff: 20,
        drainRate: 0.025,
        rechargeRate: 0.03,
        lowCharge: 0.3,
    };

    private readonly _params: LampParams = { ...LampModel._DEFAULT_PARAMS };
    private _charge = LampModel._FULL_CHARGE;
    private _pivotX = 0;
    private _pivotZ = 0;
    private _angle = 0;
    private _distance = 0;
    private _isAimed = false;

    public reset(): void {
        this._charge = LampModel._FULL_CHARGE;
        this._isAimed = false;
        this._updatePivot();
        this._angle = BoatModel.heading;
        this._distance = MathUtils.lerp(this._params.minTargetDistance, this._params.maxTargetDistance, 0.5);
    }

    public updateCharge(dt: number, crankSpeed: number): void {
        const change = this._params.rechargeRate * Math.abs(crankSpeed) - this._params.drainRate;
        this._charge = MathUtils.clamp(this._charge + change * dt, 0, LampModel._FULL_CHARGE);
    }

    private _updatePivot(): void {
        this._pivotX = BoatModel.x + Math.sin(BoatModel.heading) * this._params.pivotForward;
        this._pivotZ = BoatModel.z + Math.cos(BoatModel.heading) * this._params.pivotForward;
    }

    private _getAimDistance(pitch: number): number {
        const { minPitch, maxPitch, minTargetDistance, maxTargetDistance } = this._params;
        const pitchRatio = MathUtils.clamp(
            (pitch - minPitch * MathUtils.DEG2RAD) / ((maxPitch - minPitch) * MathUtils.DEG2RAD),
            0,
            1
        );
        return MathUtils.lerp(minTargetDistance, maxTargetDistance, pitchRatio);
    }

    private _getRelativeAngle(angle: number): number {
        const maxRelativeAngle = this._params.maxAngleFromHeading * MathUtils.DEG2RAD;
        const relativeAngle = AngleUtils.Wrap(angle - BoatModel.heading);
        return MathUtils.clamp(relativeAngle, -maxRelativeAngle, maxRelativeAngle);
    }

    private _updateAim(dt: number, yaw: number, pitch: number): void {
        const aimAngle = BoatModel.heading + this._getRelativeAngle(BoatModel.heading + yaw);
        const aimDistance = this._getAimDistance(pitch);
        if (this._isAimed) {
            const maxTurn = this._params.turnRate * MathUtils.DEG2RAD * dt;
            const turn = AngleUtils.Wrap(aimAngle - this._angle);
            this._angle += MathUtils.clamp(turn, -maxTurn, maxTurn);
            this._distance = MathUtils.damp(this._distance, aimDistance, this._params.distanceResponse, dt);
        } else {
            this._angle = aimAngle;
            this._distance = aimDistance;
            this._isAimed = true;
        }
        this._angle = BoatModel.heading + this._getRelativeAngle(this._angle);
    }

    public update(dt: number, yaw: number, pitch: number, crankSpeed: number): void {
        this.updateCharge(dt, crankSpeed);
        this._updatePivot();
        this._updateAim(dt, yaw, pitch);
    }

    public setupDebug(folder: FolderApi): void {
        const lampFolder = folder.addFolder({ title: 'Lamp Model', expanded: false });
        lampFolder.addBinding(this, 'charge', { readonly: true });
        lampFolder.addBinding(this, 'power', { readonly: true });
        lampFolder.addBinding(this, 'distance', { readonly: true });
        lampFolder.addBinding(this._params, 'minTargetDistance', { min: 0, max: 20, step: 0.5 });
        lampFolder.addBinding(this._params, 'maxTargetDistance', { min: 10, max: 150, step: 1 });
        lampFolder.addBinding(this._params, 'maxAngleFromHeading', { min: 10, max: 180, step: 1 });
        lampFolder.addBinding(this._params, 'minPitch', { min: -90, max: 0, step: 1 });
        lampFolder.addBinding(this._params, 'maxPitch', { min: 0, max: 90, step: 1 });
        lampFolder.addBinding(this._params, 'turnRate', { min: 10, max: 720, step: 5 });
        lampFolder.addBinding(this._params, 'distanceResponse', { min: 0.5, max: 30, step: 0.5 });
        lampFolder.addBinding(this._params, 'nearSpotRadius', { min: 0.5, max: 20, step: 0.5 });
        lampFolder.addBinding(this._params, 'farSpotRadius', { min: 0.5, max: 20, step: 0.5 });
        lampFolder.addBinding(this._params, 'falloff', { min: 1, max: 60, step: 1 });
        lampFolder.addBinding(this._params, 'drainRate', { min: 0, max: 0.2, step: 0.005 });
        lampFolder.addBinding(this._params, 'rechargeRate', { min: 0, max: 0.2, step: 0.005 });
        lampFolder.addBinding(this._params, 'lowCharge', { min: 0, max: 1, step: 0.01 });
    }

    public get charge(): number {
        return this._charge;
    }

    public get power(): number {
        const { lowCharge } = this._params;
        if (lowCharge <= 0) return this._charge > 0 ? 1 : 0;
        const ratio = Math.min(1, this._charge / lowCharge);
        return ratio * ratio * (3 - 2 * ratio);
    }

    public get isLowCharge(): boolean {
        return this._charge < this._params.lowCharge;
    }

    public get pivotX(): number {
        return this._pivotX;
    }

    public get pivotZ(): number {
        return this._pivotZ;
    }

    public get pivotForward(): number {
        return this._params.pivotForward;
    }

    public get angle(): number {
        return this._angle;
    }

    public get distance(): number {
        return this._distance;
    }

    public get spotRadius(): number {
        const { minTargetDistance, maxTargetDistance, nearSpotRadius, farSpotRadius } = this._params;
        const span = maxTargetDistance - minTargetDistance;
        const focus = span > 0 ? MathUtils.clamp((this._distance - minTargetDistance) / span, 0, 1) : 1;
        return MathUtils.lerp(nearSpotRadius, farSpotRadius, focus);
    }

    public get reach(): number {
        return this._distance + this._params.falloff;
    }

    public get coneAngle(): number {
        return Math.atan2(this.spotRadius, this._distance);
    }
}

export default new LampModel();

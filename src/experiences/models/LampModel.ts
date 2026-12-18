import { GameState } from '@/constants/GameState';
import { KrakenPhase } from '@/constants/KrakenPhase';
import { ZoneId } from '@/constants/ZoneId';
import BoatModel from '@/models/BoatModel';
import GameModel from '@/models/GameModel';
import KrakenModel from '@/models/KrakenModel';
import StormModel from '@/models/StormModel';
import ZoneModel from '@/models/ZoneModel';
import AngleUtils from '@/utils/AngleUtils';
import HarmonicUtils, { type Harmonic } from '@/utils/HarmonicUtils';
import { Action } from '@benjos/cookware';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

interface LampParams {
    pivotForward: number;
    minTargetDistance: number;
    maxTargetDistance: number;
    fogMaxTargetDistance: number;
    maxAngleFromHeading: number;
    minPitch: number;
    maxPitch: number;
    turnRate: number;
    distanceResponse: number;
    nearSpotRadius: number;
    farSpotRadius: number;
    watchTargetDistance: number;
    watchSpotRadius: number;
    watchResponse: number;
    reachMargin: number;
    spillRatio: number;
    swayAngle: number;
    swayDepth: number;
    swaySpeed: number;
    crankShake: number;
    stormSway: number;
    drainRate: number;
    nearDrainFactor: number;
    farDrainFactor: number;
    rechargeRate: number;
    minCrankSpeed: number;
    overloadRate: number;
    overloadCooling: number;
    recoveredCharge: number;
    startCharge: number;
    lowCharge: number;
    flickerSpeed: number;
    flickerAmount: number;
    dropoutRate: number;
    unstableDropoutRate: number;
    minDropoutDuration: number;
    maxDropoutDuration: number;
    dropoutLevel: number;
    sinkDrainRate: number;
    ignitionDuration: number;
}

class LampModel {
    private static readonly _FULL_CHARGE: number = 1;
    private static readonly _PIVOT_HEIGHT: number = 1;
    private static readonly _SHAKE_RESPONSE: number = 4;
    private static readonly _FLICKER_SECOND_RATE: number = 0.37;
    private static readonly _FLICKER_SECOND_PHASE: number = 1.3;
    private static readonly _ANGLE_HARMONICS: readonly Harmonic[] = [
        { rate: 1, phase: 0, weight: 0.6 },
        { rate: 2.3, phase: 1.7, weight: 0.3 },
        { rate: 5.1, phase: 0.4, weight: 0.1 },
    ];
    private static readonly _DEPTH_HARMONICS: readonly Harmonic[] = [
        { rate: 1.3, phase: 2.1, weight: 0.6 },
        { rate: 3.7, phase: 0.9, weight: 0.4 },
    ];
    private static readonly _DEFAULT_PARAMS: LampParams = {
        pivotForward: 0.73,
        minTargetDistance: 5,
        maxTargetDistance: 50,
        fogMaxTargetDistance: 25,
        maxAngleFromHeading: 100,
        minPitch: -30,
        maxPitch: 30,
        turnRate: 60,
        distanceResponse: 3,
        nearSpotRadius: 6,
        farSpotRadius: 6,
        watchTargetDistance: 14,
        watchSpotRadius: 8,
        watchResponse: 2,
        reachMargin: 0.4,
        spillRatio: 1.8,
        swayAngle: 0.7,
        swayDepth: 0.03,
        swaySpeed: 1.1,
        crankShake: 0.25,
        stormSway: 2,
        drainRate: 0.05,
        nearDrainFactor: 0.6,
        farDrainFactor: 1.8,
        rechargeRate: 0.03,
        minCrankSpeed: 1,
        overloadRate: 0.14,
        overloadCooling: 0.3,
        recoveredCharge: 0.5,
        startCharge: 0.5,
        lowCharge: 0.3,
        flickerSpeed: 23,
        flickerAmount: 0.5,
        dropoutRate: 0.03,
        unstableDropoutRate: 2.5,
        minDropoutDuration: 0.05,
        maxDropoutDuration: 0.2,
        dropoutLevel: 0.12,
        sinkDrainRate: 0.5,
        ignitionDuration: 1.5,
    };

    private readonly _params: LampParams = { ...LampModel._DEFAULT_PARAMS };
    private _charge = LampModel._FULL_CHARGE;
    private _pivotX = 0;
    private _pivotZ = 0;
    private _angle = 0;
    private _distance = 0;
    private _isAimed = false;
    private _watch = 0;
    private _overload = 0;
    private _isOverloaded = false;
    private _isKeptCharged = false;
    private _hasRecalibrationStarted = false;
    private _shake = 0;
    private _swayTime = 0;
    private _swayAngle = 0;
    private _swayFactor = 1;
    private _flickerTime = 0;
    private _dropoutTime = 0;
    public readonly onOverload = new Action();
    public readonly onRecover = new Action();

    public reset(): void {
        this._charge = this._params.startCharge;
        this._isAimed = false;
        this._watch = 0;
        this._overload = 0;
        this._isOverloaded = false;
        this._isKeptCharged = false;
        this._hasRecalibrationStarted = false;
        this._shake = 0;
        this._swayTime = 0;
        this._swayAngle = 0;
        this._swayFactor = 1;
        this._flickerTime = 0;
        this._dropoutTime = 0;
        this._updatePivot();
        this._angle = BoatModel.heading;
        this._distance = MathUtils.lerp(this._params.minTargetDistance, this._params.maxTargetDistance, 0.5);
    }

    public cut(): void {
        this._charge = 0;
    }

    public keepCharged(): void {
        this._isKeptCharged = true;
    }

    public updateCharge(dt: number, crankSpeed: number): void {
        if (this._isKeptCharged) {
            this._charge = LampModel._FULL_CHARGE;
            return;
        }
        if (this._isOverloaded) return;
        const { rechargeRate, drainRate, nearDrainFactor, farDrainFactor, minCrankSpeed } = this._params;
        const crank = Math.abs(crankSpeed) >= minCrankSpeed ? Math.abs(crankSpeed) : 0;
        const drain = drainRate * MathUtils.lerp(nearDrainFactor, farDrainFactor, this.focus);
        const change = rechargeRate * crank - drain;
        this._charge = MathUtils.clamp(this._charge + change * dt, 0, LampModel._FULL_CHARGE);
        this._updateOverload(dt, crank);
    }

    private _updateOverload(dt: number, crank: number): void {
        const { overloadRate, overloadCooling } = this._params;
        const heating = this._charge >= LampModel._FULL_CHARGE ? overloadRate * crank : 0;
        this._overload = MathUtils.clamp(this._overload + (heating - overloadCooling) * dt, 0, 1);
        if (this._overload >= 1) this._overloadLamp();
    }

    private _overloadLamp(): void {
        this._isOverloaded = true;
        this._hasRecalibrationStarted = false;
        this.onOverload.execute();
    }

    private _updateRecalibration(isCalibrating: boolean): void {
        if (!this._isOverloaded) return;
        if (isCalibrating) {
            this._hasRecalibrationStarted = true;
            return;
        }
        if (this._hasRecalibrationStarted) this._recover();
    }

    private _recover(): void {
        this._isOverloaded = false;
        this._overload = 0;
        this._charge = this._params.recoveredCharge;
        this.onRecover.execute();
    }

    private _updatePivot(): void {
        this._pivotX = BoatModel.x + Math.sin(BoatModel.heading) * this._params.pivotForward;
        this._pivotZ = BoatModel.z + Math.cos(BoatModel.heading) * this._params.pivotForward;
    }

    private _getMaxTargetDistance(): number {
        const { maxTargetDistance, fogMaxTargetDistance } = this._params;
        return MathUtils.lerp(maxTargetDistance, fogMaxTargetDistance, ZoneModel.getBoatWeight(ZoneId.FOG));
    }

    private _getAimDistance(pitch: number): number {
        const { minPitch, maxPitch, minTargetDistance, watchTargetDistance } = this._params;
        const pitchRatio = MathUtils.clamp(
            (pitch - minPitch * MathUtils.DEG2RAD) / ((maxPitch - minPitch) * MathUtils.DEG2RAD),
            0,
            1
        );
        const distance = MathUtils.lerp(minTargetDistance, this._getMaxTargetDistance(), pitchRatio);
        return MathUtils.lerp(distance, watchTargetDistance, this._watch);
    }

    private _updateWatch(dt: number): void {
        const target = KrakenModel.phase === KrakenPhase.WATCH ? 1 : 0;
        this._watch = MathUtils.damp(this._watch, target, this._params.watchResponse, dt);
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

    public aimAhead(dt: number): void {
        if (this._isOverloaded) this._recover();
        this.keepCharged();
        this.update(dt, 0, 0, 0, false);
    }

    public sink(dt: number, yaw: number, pitch: number): void {
        this._isKeptCharged = false;
        this._charge = Math.max(0, this._charge - this._params.sinkDrainRate * dt);
        this.update(dt, yaw, pitch, 0, false);
    }

    public update(dt: number, yaw: number, pitch: number, crankSpeed: number, isCalibrating: boolean): void {
        this.updateCharge(dt, crankSpeed);
        this._updateRecalibration(isCalibrating);
        this._updatePivot();
        this._updateWatch(dt);
        this._updateAim(dt, yaw, pitch);
        this._updateSway(dt, crankSpeed);
        this._updateFlicker(dt);
    }

    private _updateSway(dt: number, crankSpeed: number): void {
        const { swayAngle, swayDepth, swaySpeed, crankShake, stormSway } = this._params;
        this._shake = MathUtils.damp(this._shake, Math.abs(crankSpeed), LampModel._SHAKE_RESPONSE, dt);
        const shake = 1 + crankShake * this._shake;
        this._swayTime += dt * swaySpeed * shake;
        const amplitude = shake * (1 + stormSway * StormModel.intensity);
        const angleWave = HarmonicUtils.Sum(this._swayTime, LampModel._ANGLE_HARMONICS);
        const depthWave = HarmonicUtils.Sum(this._swayTime, LampModel._DEPTH_HARMONICS);
        this._swayAngle = swayAngle * MathUtils.DEG2RAD * amplitude * angleWave;
        this._swayFactor = 1 + swayDepth * amplitude * depthWave;
    }

    private _updateFlicker(dt: number): void {
        const { dropoutRate, unstableDropoutRate, minDropoutDuration, maxDropoutDuration } = this._params;
        this._flickerTime += dt;
        if (this._dropoutTime > 0) {
            this._dropoutTime -= dt;
            return;
        }
        const chance = (dropoutRate + unstableDropoutRate * this._getInstability()) * dt;
        if (Math.random() < chance) this._dropoutTime = MathUtils.randFloat(minDropoutDuration, maxDropoutDuration);
    }

    private _getSteadyPower(): number {
        if (this._isOverloaded || GameModel.state === GameState.CALIBRATION) return 0;
        const { lowCharge } = this._params;
        if (lowCharge <= 0) return this._charge > 0 ? 1 : 0;
        const ratio = Math.min(1, this._charge / lowCharge);
        return ratio * ratio * (3 - 2 * ratio);
    }

    private _getInstability(): number {
        return Math.max(1 - this._getSteadyPower(), this._overload, this._getIgnition());
    }

    private _getIgnition(): number {
        const { ignitionDuration } = this._params;
        if (GameModel.state !== GameState.SAILING || ignitionDuration <= 0) return 0;
        return Math.max(0, 1 - GameModel.stateTime / ignitionDuration);
    }

    public setupDebug(folder: FolderApi): void {
        const lampFolder = folder.addFolder({ title: 'Lamp Model', expanded: false });
        lampFolder.addBinding(this, 'charge', { readonly: true });
        lampFolder.addBinding(this, 'power', { readonly: true });
        lampFolder.addBinding(this, 'overload', { readonly: true });
        lampFolder.addBinding(this, 'distance', { readonly: true });
        lampFolder.addBinding(this._params, 'minTargetDistance', { min: 0, max: 20, step: 0.5 });
        lampFolder.addBinding(this._params, 'maxTargetDistance', { min: 10, max: 150, step: 1 });
        lampFolder.addBinding(this._params, 'fogMaxTargetDistance', { min: 10, max: 150, step: 1 });
        lampFolder.addBinding(this._params, 'maxAngleFromHeading', { min: 10, max: 180, step: 1 });
        lampFolder.addBinding(this._params, 'minPitch', { min: -90, max: 0, step: 1 });
        lampFolder.addBinding(this._params, 'maxPitch', { min: 0, max: 90, step: 1 });
        lampFolder.addBinding(this._params, 'turnRate', { min: 10, max: 720, step: 5 });
        lampFolder.addBinding(this._params, 'distanceResponse', { min: 0.5, max: 30, step: 0.5 });
        lampFolder.addBinding(this._params, 'nearSpotRadius', { min: 0.5, max: 20, step: 0.5 });
        lampFolder.addBinding(this._params, 'farSpotRadius', { min: 0.5, max: 20, step: 0.5 });
        lampFolder.addBinding(this._params, 'watchTargetDistance', { min: 2, max: 50, step: 0.5 });
        lampFolder.addBinding(this._params, 'watchSpotRadius', { min: 0.5, max: 20, step: 0.5 });
        lampFolder.addBinding(this._params, 'watchResponse', { min: 0.1, max: 10, step: 0.1 });
        lampFolder.addBinding(this._params, 'reachMargin', { min: 0, max: 2, step: 0.05 });
        lampFolder.addBinding(this._params, 'spillRatio', { min: 1, max: 4, step: 0.05 });
        lampFolder.addBinding(this._params, 'swayAngle', { min: 0, max: 5, step: 0.05 });
        lampFolder.addBinding(this._params, 'swayDepth', { min: 0, max: 0.2, step: 0.005 });
        lampFolder.addBinding(this._params, 'swaySpeed', { min: 0, max: 5, step: 0.05 });
        lampFolder.addBinding(this._params, 'crankShake', { min: 0, max: 1, step: 0.01 });
        lampFolder.addBinding(this._params, 'stormSway', { min: 0, max: 5, step: 0.1 });
        lampFolder.addBinding(this._params, 'drainRate', { min: 0, max: 0.2, step: 0.005 });
        lampFolder.addBinding(this._params, 'nearDrainFactor', { min: 0, max: 3, step: 0.05 });
        lampFolder.addBinding(this._params, 'farDrainFactor', { min: 0, max: 3, step: 0.05 });
        lampFolder.addBinding(this._params, 'rechargeRate', { min: 0, max: 0.2, step: 0.005 });
        lampFolder.addBinding(this._params, 'minCrankSpeed', { min: 0, max: 5, step: 0.1 });
        lampFolder.addBinding(this._params, 'lowCharge', { min: 0, max: 1, step: 0.01 });
        lampFolder.addBinding(this._params, 'flickerSpeed', { min: 1, max: 60, step: 1 });
        lampFolder.addBinding(this._params, 'flickerAmount', { min: 0, max: 1, step: 0.05 });
        lampFolder.addBinding(this._params, 'dropoutRate', { min: 0, max: 1, step: 0.01 });
        lampFolder.addBinding(this._params, 'unstableDropoutRate', { min: 0, max: 10, step: 0.1 });
        lampFolder.addBinding(this._params, 'dropoutLevel', { min: 0, max: 1, step: 0.01 });
        lampFolder.addBinding(this._params, 'sinkDrainRate', { min: 0, max: 5, step: 0.05 });
        lampFolder.addBinding(this._params, 'ignitionDuration', { min: 0, max: 5, step: 0.1 });
        lampFolder.addBinding(this._params, 'overloadRate', { min: 0, max: 0.5, step: 0.005 });
        lampFolder.addBinding(this._params, 'overloadCooling', { min: 0, max: 1, step: 0.01 });
        lampFolder.addBinding(this._params, 'recoveredCharge', { min: 0, max: 1, step: 0.05 });
        lampFolder.addBinding(this._params, 'startCharge', { min: 0, max: 1, step: 0.05 });
    }

    public get charge(): number {
        return this._charge;
    }

    public get power(): number {
        const { flickerSpeed, flickerAmount, dropoutLevel } = this._params;
        const phase = this._flickerTime * flickerSpeed;
        const wobble =
            0.5 +
            0.5 * Math.sin(phase) * Math.sin(phase * LampModel._FLICKER_SECOND_RATE + LampModel._FLICKER_SECOND_PHASE);
        const flicker = 1 - flickerAmount * this._getInstability() * wobble;
        const dropout = this._dropoutTime > 0 ? dropoutLevel : 1;
        return this._getSteadyPower() * flicker * dropout;
    }

    public get overload(): number {
        return this._overload;
    }

    public get isOverloaded(): boolean {
        return this._isOverloaded;
    }

    public get isRecalibrating(): boolean {
        return this._isOverloaded && this._hasRecalibrationStarted;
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

    public get pivotHeight(): number {
        return LampModel._PIVOT_HEIGHT;
    }

    public get angle(): number {
        return this._angle + this._swayAngle;
    }

    public get distance(): number {
        return this._distance * this._swayFactor;
    }

    public get focus(): number {
        const { minTargetDistance } = this._params;
        const span = this._getMaxTargetDistance() - minTargetDistance;
        return span > 0 ? MathUtils.clamp((this._distance - minTargetDistance) / span, 0, 1) : 1;
    }

    public get spotRadius(): number {
        const { nearSpotRadius, farSpotRadius, watchSpotRadius } = this._params;
        return MathUtils.lerp(MathUtils.lerp(nearSpotRadius, farSpotRadius, this.focus), watchSpotRadius, this._watch);
    }

    public get reach(): number {
        return this.distance * (1 + this._params.reachMargin) + this.spotRadius;
    }

    public get maxAngleFromHeading(): number {
        return this._params.maxAngleFromHeading * MathUtils.DEG2RAD;
    }

    public get coneAngle(): number {
        return Math.atan2(this.spotRadius, this.distance);
    }

    public get spillRatio(): number {
        return this._params.spillRatio;
    }

    public get spillAngle(): number {
        return Math.atan(Math.tan(this.coneAngle) * this._params.spillRatio);
    }
}

export default new LampModel();

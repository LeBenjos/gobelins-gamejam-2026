import { KrakenPhase } from '@/constants/KrakenPhase';
import { TentaclePhase } from '@/constants/TentaclePhase';
import { TentacleStrike } from '@/constants/TentacleStrike';
import BoatModel from '@/models/BoatModel';
import HullModel from '@/models/HullModel';
import KrakenModel from '@/models/KrakenModel';
import AngleUtils from '@/utils/AngleUtils';
import { Action } from '@benjos/cookware';
import { MathUtils, Vector2, Vector3 } from 'three';
import type { FolderApi } from 'tweakpane';

export interface Tentacle {
    strike: TentacleStrike;
    phase: TentaclePhase;
    phaseTime: number;
    phaseDepth: number;
    x: number;
    z: number;
    anchorAngle: number;
    anchorDistance: number;
    heading: number;
    length: number;
    lean: number;
    bend: number;
    curl: number;
    depth: number;
    writhe: number;
    seed: number;
}

interface TentaclePose {
    lean: number;
    bend: number;
    curl: number;
}

interface TentaclesParams {
    length: number;
    restDepth: number;
    maxCount: number;
    firstSpawnDelay: number;
    minSpawnInterval: number;
    maxSpawnInterval: number;
    minSpawnAngle: number;
    maxSpawnAngle: number;
    strikeAlong: number;
    riseDuration: number;
    riseOvershoot: number;
    uncurlDelay: number;
    rearDuration: number;
    rearHold: number;
    slamDuration: number;
    tipLag: number;
    diveDuration: number;
    sinkDuration: number;
    turnRate: number;
    trackSpeed: number;
    hitStart: number;
    hitWidth: number;
    pushSpeed: number;
    wrapLength: number;
    wrapRestDepth: number;
    wrapDistance: number;
    wrapRiseDuration: number;
    wrapStagger: number;
    wrapStrikeDuration: number;
    wrapSinkDepth: number;
}

class TentaclesModel {
    private static readonly _POOL_SIZE: number = 5;
    private static readonly _WRAP_COUNT: number = 3;
    private static readonly _WRAP_ANGLE_SPREAD: number = 0.35;
    private static readonly _WRAP_DISTANCE_SPREAD: number = 0.15;
    private static readonly _BODY_SHARE: number = 0.6;
    private static readonly _MIN_HALF_TURN: number = 1e-4;
    private static readonly _SURFACE_SAMPLES: number = 16;
    private static readonly _SUBMERGED: number = -1;
    private static readonly _REAR_WRITHE: number = 0.3;
    private static readonly _DIVE_WRITHE: number = 0.5;
    private static readonly _SINK_WRITHE: number = 0.6;
    private static readonly _WRAP_WRITHE: number = 0.5;
    private static readonly _EMERGE_POSE: Readonly<TentaclePose> = { lean: 0.05, bend: 0.3, curl: 2.6 };
    private static readonly _RISE_POSE: Readonly<TentaclePose> = { lean: 0.1, bend: 0.35, curl: 0.8 };
    private static readonly _REAR_POSE: Readonly<TentaclePose> = { lean: -0.25, bend: -0.2, curl: -1 };
    private static readonly _IMPACT_POSE: Readonly<TentaclePose> = { lean: 0.3, bend: 1.3, curl: 0.6 };
    private static readonly _DIVE_POSE: Readonly<TentaclePose> = { lean: 1.3, bend: 1.6, curl: 1 };
    private static readonly _WRAP_POSE: Readonly<TentaclePose> = { lean: 0.3, bend: 1.6, curl: 1.6 };
    private static readonly _DEFAULT_PARAMS: TentaclesParams = {
        length: 18,
        restDepth: 3.5,
        maxCount: 2,
        firstSpawnDelay: 1.5,
        minSpawnInterval: 2.5,
        maxSpawnInterval: 4.5,
        minSpawnAngle: 20,
        maxSpawnAngle: 70,
        strikeAlong: 0.85,
        riseDuration: 1.8,
        riseOvershoot: 1.2,
        uncurlDelay: 0.25,
        rearDuration: 1.8,
        rearHold: 0.25,
        slamDuration: 0.45,
        tipLag: 0.3,
        diveDuration: 1.4,
        sinkDuration: 1.2,
        turnRate: 90,
        trackSpeed: 4,
        hitStart: 0.6,
        hitWidth: 0.8,
        pushSpeed: 3,
        wrapLength: 11,
        wrapRestDepth: 1.5,
        wrapDistance: 6,
        wrapRiseDuration: 1.1,
        wrapStagger: 0.25,
        wrapStrikeDuration: 0.35,
        wrapSinkDepth: 2.5,
    };

    private readonly _params: TentaclesParams = { ...TentaclesModel._DEFAULT_PARAMS };
    private readonly _tentacles: Tentacle[] = Array.from({ length: TentaclesModel._POOL_SIZE }, () => ({
        strike: TentacleStrike.BOAT,
        phase: TentaclePhase.IDLE,
        phaseTime: 0,
        phaseDepth: 0,
        x: 0,
        z: 0,
        anchorAngle: 0,
        anchorDistance: 0,
        heading: 0,
        length: 0,
        lean: 0,
        bend: 0,
        curl: 0,
        depth: 0,
        writhe: 0,
        seed: 0,
    }));
    private readonly _profile = new Vector2();
    private readonly _sample = new Vector3();
    private _spawnTime = TentaclesModel._DEFAULT_PARAMS.firstSpawnDelay;
    private _hasWrapped = false;
    public readonly onSlam = new Action<[Readonly<Tentacle>]>();
    public readonly onBoatHit = new Action();
    public readonly onWrap = new Action();

    private static _EaseIn(ratio: number): number {
        return ratio ** 3;
    }

    private static _EaseInOut(ratio: number): number {
        return 0.5 - 0.5 * Math.cos(Math.PI * ratio);
    }

    private static _EaseOutBack(ratio: number, overshoot: number): number {
        const shifted = ratio - 1;
        return 1 + (overshoot + 1) * shifted ** 3 + overshoot * shifted ** 2;
    }

    private static _AddArc(startAngle: number, turn: number, arcLength: number, target: Vector2): void {
        const halfTurn = Math.max(Math.abs(turn * 0.5), TentaclesModel._MIN_HALF_TURN);
        const middle = startAngle + turn * 0.5;
        const chord = (arcLength * Math.sin(halfTurn)) / halfTurn;
        target.x += Math.sin(middle) * chord;
        target.y += Math.cos(middle) * chord;
    }

    private static _GetProfile(pose: Readonly<TentaclePose>, length: number, along: number, target: Vector2): Vector2 {
        const share = TentaclesModel._BODY_SHARE;
        const bodyAlong = Math.min(along, share);
        const tipAlong = Math.max(along - share, 0);
        target.set(0, 0);
        TentaclesModel._AddArc(pose.lean, (pose.bend * bodyAlong) / share, bodyAlong * length, target);
        TentaclesModel._AddArc(pose.lean + pose.bend, (pose.curl * tipAlong) / (1 - share), tipAlong * length, target);
        return target;
    }

    public reset(): void {
        for (const tentacle of this._tentacles) tentacle.phase = TentaclePhase.IDLE;
        this._spawnTime = this._params.firstSpawnDelay;
        this._hasWrapped = false;
    }

    private _updateSpawn(dt: number): void {
        const { minSpawnInterval, maxSpawnInterval, maxCount } = this._params;
        this._spawnTime -= dt;
        if (this._spawnTime > 0 || this.activeCount >= maxCount) return;
        const tentacle = this._findIdle();
        if (!tentacle) return;
        this._spawnTime = MathUtils.randFloat(minSpawnInterval, maxSpawnInterval);
        this._spawnAttack(tentacle);
    }

    private _findIdle(): Tentacle | undefined {
        return this._tentacles.find((candidate) => candidate.phase === TentaclePhase.IDLE);
    }

    private _getImpactReach(length: number, along: number): number {
        return TentaclesModel._GetProfile(TentaclesModel._IMPACT_POSE, length, along, this._profile).x;
    }

    private _spawnAttack(tentacle: Tentacle): void {
        const { length, strikeAlong, minSpawnAngle, maxSpawnAngle, riseDuration, rearDuration, slamDuration } =
            this._params;
        const impactTime = riseDuration + rearDuration + slamDuration;
        const targetX = BoatModel.x + BoatModel.velocityX * impactTime;
        const targetZ = BoatModel.z + BoatModel.velocityZ * impactTime;
        const side = Math.random() < 0.5 ? -1 : 1;
        const angle = BoatModel.heading + side * MathUtils.degToRad(MathUtils.randFloat(minSpawnAngle, maxSpawnAngle));
        const distance = this._getImpactReach(length, strikeAlong);
        tentacle.x = targetX + Math.sin(angle) * distance;
        tentacle.z = targetZ + Math.cos(angle) * distance;
        tentacle.heading = Math.atan2(targetX - tentacle.x, targetZ - tentacle.z);
        this._spawn(tentacle, TentacleStrike.BOAT, length, TentaclePhase.RISE);
    }

    private _spawn(tentacle: Tentacle, strike: TentacleStrike, length: number, phase: TentaclePhase): void {
        tentacle.strike = strike;
        tentacle.length = length;
        tentacle.depth = length;
        tentacle.writhe = 1;
        tentacle.seed = Math.random();
        this._setPose(tentacle, TentaclesModel._EMERGE_POSE);
        this._setPhase(tentacle, phase);
    }

    private _withdraw(): void {
        this._spawnTime = this._params.firstSpawnDelay;
        for (const tentacle of this._tentacles) this._abort(tentacle);
    }

    private _wrapBoat(): void {
        const { wrapLength, wrapDistance, wrapStagger } = this._params;
        const distanceSpread = TentaclesModel._WRAP_DISTANCE_SPREAD;
        const startAngle = Math.random() * Math.PI * 2;
        this._hasWrapped = true;
        for (let index = 0; index < TentaclesModel._WRAP_COUNT; index++) {
            const tentacle = this._findIdle();
            if (!tentacle) break;
            const spread = MathUtils.randFloatSpread(2 * TentaclesModel._WRAP_ANGLE_SPREAD);
            tentacle.anchorAngle = startAngle + (index / TentaclesModel._WRAP_COUNT) * Math.PI * 2 + spread;
            tentacle.anchorDistance = wrapDistance * MathUtils.randFloat(1 - distanceSpread, 1 + distanceSpread);
            this._spawn(tentacle, TentacleStrike.WRAP, wrapLength, TentaclePhase.RISE);
            tentacle.phaseTime = -index * wrapStagger;
            this._followBoat(tentacle);
        }
        this.onWrap.execute();
    }

    private _abort(tentacle: Tentacle): void {
        if (tentacle.phase === TentaclePhase.RISE || tentacle.phase === TentaclePhase.REAR)
            this._setPhase(tentacle, TentaclePhase.SINK);
    }

    private _setPhase(tentacle: Tentacle, phase: TentaclePhase): void {
        tentacle.phase = phase;
        tentacle.phaseTime = 0;
        tentacle.phaseDepth = tentacle.depth;
    }

    private _setPose(tentacle: Tentacle, pose: Readonly<TentaclePose>): void {
        tentacle.lean = pose.lean;
        tentacle.bend = pose.bend;
        tentacle.curl = pose.curl;
    }

    private _blendPose(
        tentacle: Tentacle,
        from: Readonly<TentaclePose>,
        to: Readonly<TentaclePose>,
        bodyRatio: number,
        tipRatio: number
    ): void {
        tentacle.lean = MathUtils.lerp(from.lean, to.lean, bodyRatio);
        tentacle.bend = MathUtils.lerp(from.bend, to.bend, bodyRatio);
        tentacle.curl = MathUtils.lerp(from.curl, to.curl, tipRatio);
    }

    private _getRestDepth(tentacle: Tentacle): number {
        return tentacle.strike === TentacleStrike.WRAP ? this._params.wrapRestDepth : this._params.restDepth;
    }

    private _getRiseDuration(tentacle: Tentacle): number {
        if (tentacle.strike === TentacleStrike.WRAP) return this._params.wrapRiseDuration;
        return this._params.riseDuration;
    }

    private _getLaggedRatio(ratio: number, lag: number): number {
        return MathUtils.clamp((ratio - lag) / (1 - lag), 0, 1);
    }

    private _updateTentacle(tentacle: Tentacle, dt: number): void {
        tentacle.phaseTime += dt;
        if (tentacle.strike !== TentacleStrike.BOAT) this._followBoat(tentacle);
        switch (tentacle.phase) {
            case TentaclePhase.RISE:
                this._rise(tentacle, dt);
                break;
            case TentaclePhase.REAR:
                this._rear(tentacle);
                break;
            case TentaclePhase.SLAM:
                this._slam(tentacle);
                break;
            case TentaclePhase.DIVE:
                this._dive(tentacle);
                break;
            case TentaclePhase.SINK:
                this._sink(tentacle);
                break;
            case TentaclePhase.WRAP:
                this._wrap(tentacle);
                break;
        }
    }

    private _followBoat(tentacle: Tentacle): void {
        const angle = BoatModel.heading + tentacle.anchorAngle;
        tentacle.x = BoatModel.x + Math.sin(angle) * tentacle.anchorDistance;
        tentacle.z = BoatModel.z + Math.cos(angle) * tentacle.anchorDistance;
        tentacle.heading = Math.atan2(BoatModel.x - tentacle.x, BoatModel.z - tentacle.z);
    }

    private _rise(tentacle: Tentacle, dt: number): void {
        const { riseOvershoot, uncurlDelay } = this._params;
        const duration = this._getRiseDuration(tentacle);
        const ratio = MathUtils.clamp(tentacle.phaseTime / duration, 0, 1);
        const rising = TentaclesModel._EaseOutBack(ratio, riseOvershoot);
        tentacle.depth = MathUtils.lerp(tentacle.length, this._getRestDepth(tentacle), rising);
        const uncurl = TentaclesModel._EaseInOut(this._getLaggedRatio(ratio, uncurlDelay));
        this._blendPose(tentacle, TentaclesModel._EMERGE_POSE, TentaclesModel._RISE_POSE, ratio, uncurl);
        tentacle.writhe = 1;
        if (tentacle.strike === TentacleStrike.BOAT) this._track(tentacle, duration, dt);
        if (ratio < 1) return;
        this._setPhase(tentacle, tentacle.strike === TentacleStrike.WRAP ? TentaclePhase.WRAP : TentaclePhase.REAR);
    }

    private _track(tentacle: Tentacle, riseDuration: number, dt: number): void {
        const { rearDuration, slamDuration, turnRate, trackSpeed, strikeAlong } = this._params;
        const impactTime = riseDuration - tentacle.phaseTime + rearDuration + slamDuration;
        const targetX = BoatModel.x + BoatModel.velocityX * impactTime;
        const targetZ = BoatModel.z + BoatModel.velocityZ * impactTime;
        const turn = AngleUtils.Wrap(Math.atan2(targetX - tentacle.x, targetZ - tentacle.z) - tentacle.heading);
        const maxTurn = MathUtils.degToRad(turnRate) * dt;
        tentacle.heading += MathUtils.clamp(turn, -maxTurn, maxTurn);
        const reach = this._getImpactReach(tentacle.length, strikeAlong);
        const offsetX = targetX - Math.sin(tentacle.heading) * reach - tentacle.x;
        const offsetZ = targetZ - Math.cos(tentacle.heading) * reach - tentacle.z;
        const offset = Math.hypot(offsetX, offsetZ);
        if (offset <= 0) return;
        const step = Math.min(offset, trackSpeed * dt) / offset;
        tentacle.x += offsetX * step;
        tentacle.z += offsetZ * step;
    }

    private _rear(tentacle: Tentacle): void {
        const ratio = Math.min(1, tentacle.phaseTime / this._params.rearDuration);
        const coiling = TentaclesModel._EaseInOut(Math.min(1, ratio / (1 - this._params.rearHold)));
        const tipCoiling = TentaclesModel._EaseInOut(this._getLaggedRatio(ratio, this._params.tipLag * 0.5));
        this._blendPose(tentacle, TentaclesModel._RISE_POSE, TentaclesModel._REAR_POSE, coiling, tipCoiling);
        tentacle.writhe = MathUtils.lerp(1, TentaclesModel._REAR_WRITHE, ratio);
        if (ratio >= 1) this._setPhase(tentacle, TentaclePhase.SLAM);
    }

    private _slam(tentacle: Tentacle): void {
        const ratio = Math.min(1, tentacle.phaseTime / this._params.slamDuration);
        const whip = TentaclesModel._EaseIn(this._getLaggedRatio(ratio, this._params.tipLag));
        this._blendPose(
            tentacle,
            TentaclesModel._REAR_POSE,
            TentaclesModel._IMPACT_POSE,
            TentaclesModel._EaseIn(ratio),
            whip
        );
        tentacle.writhe = 0;
        if (ratio < 1) return;
        this._land(tentacle);
        this._setPhase(tentacle, TentaclePhase.DIVE);
    }

    private _land(tentacle: Tentacle): void {
        this.onSlam.execute(tentacle);
        if (!this._isBoatUnder(tentacle) || !HullModel.hit()) return;
        this._pushBoat(tentacle);
        this.onBoatHit.execute();
    }

    private _isBoatUnder(tentacle: Tentacle): boolean {
        const directionX = Math.sin(tentacle.heading);
        const directionZ = Math.cos(tentacle.heading);
        const start = this._getImpactReach(tentacle.length, this._params.hitStart);
        const end = this._getImpactReach(tentacle.length, 1);
        const reach = BoatModel.hitboxRadius + this._params.hitWidth;
        for (let index = 0; index < BoatModel.hitboxCircleCount; index++) {
            const offsetX = BoatModel.getHitboxCircleX(index) - tentacle.x;
            const offsetZ = BoatModel.getHitboxCircleZ(index) - tentacle.z;
            const along = MathUtils.clamp(offsetX * directionX + offsetZ * directionZ, start, end);
            const gap = Math.hypot(offsetX - directionX * along, offsetZ - directionZ * along);
            if (gap <= reach) return true;
        }
        return false;
    }

    private _pushBoat(tentacle: Tentacle): void {
        const speed = this._params.pushSpeed;
        BoatModel.push(Math.sin(tentacle.heading) * speed, Math.cos(tentacle.heading) * speed, 0);
    }

    private _dive(tentacle: Tentacle): void {
        const ratio = Math.min(1, tentacle.phaseTime / this._params.diveDuration);
        const diving = TentaclesModel._EaseIn(ratio);
        this._blendPose(tentacle, TentaclesModel._IMPACT_POSE, TentaclesModel._DIVE_POSE, diving, diving);
        tentacle.depth = MathUtils.lerp(tentacle.phaseDepth, tentacle.length, diving);
        tentacle.writhe = ratio * TentaclesModel._DIVE_WRITHE;
        if (ratio >= 1) this._setPhase(tentacle, TentaclePhase.IDLE);
    }

    private _sink(tentacle: Tentacle): void {
        const ratio = Math.min(1, tentacle.phaseTime / this._params.sinkDuration);
        tentacle.depth = MathUtils.lerp(tentacle.phaseDepth, tentacle.length, TentaclesModel._EaseIn(ratio));
        tentacle.writhe = TentaclesModel._SINK_WRITHE;
        if (ratio >= 1) this._setPhase(tentacle, TentaclePhase.IDLE);
    }

    private _wrap(tentacle: Tentacle): void {
        const { wrapStrikeDuration, wrapSinkDepth, tipLag } = this._params;
        const ratio = Math.min(1, tentacle.phaseTime / wrapStrikeDuration);
        const whip = TentaclesModel._EaseIn(this._getLaggedRatio(ratio, tipLag));
        this._blendPose(
            tentacle,
            TentaclesModel._RISE_POSE,
            TentaclesModel._WRAP_POSE,
            TentaclesModel._EaseIn(ratio),
            whip
        );
        tentacle.depth = this._getRestDepth(tentacle) + wrapSinkDepth * BoatModel.sinkProgress ** 3;
        tentacle.writhe = MathUtils.lerp(1, TentaclesModel._WRAP_WRITHE, ratio);
    }

    private _updateTentacles(dt: number): void {
        for (const tentacle of this._tentacles) {
            if (tentacle.phase !== TentaclePhase.IDLE) this._updateTentacle(tentacle, dt);
        }
    }

    public getPoint(tentacle: Readonly<Tentacle>, along: number, target: Vector3): Vector3 {
        const profile = TentaclesModel._GetProfile(tentacle, tentacle.length, along, this._profile);
        return target.set(
            tentacle.x + Math.sin(tentacle.heading) * profile.x,
            profile.y - tentacle.depth,
            tentacle.z + Math.cos(tentacle.heading) * profile.x
        );
    }

    public getSurfaceAlong(tentacle: Readonly<Tentacle>): number {
        let previousHeight = -tentacle.depth;
        for (let index = 1; index <= TentaclesModel._SURFACE_SAMPLES; index++) {
            const height = this.getPoint(tentacle, index / TentaclesModel._SURFACE_SAMPLES, this._sample).y;
            if (height >= 0) {
                const crossing = previousHeight / (previousHeight - height);
                return (index - 1 + crossing) / TentaclesModel._SURFACE_SAMPLES;
            }
            previousHeight = height;
        }
        return TentaclesModel._SUBMERGED;
    }

    public update(dt: number): void {
        if (KrakenModel.phase === KrakenPhase.TENTACLES) this._updateSpawn(dt);
        else this._withdraw();
        this._updateTentacles(dt);
    }

    public dismiss(dt: number): void {
        for (const tentacle of this._tentacles) this._abort(tentacle);
        this._updateTentacles(dt);
    }

    public drag(dt: number): void {
        if (!KrakenModel.hasSeized) {
            this.dismiss(dt);
            return;
        }
        if (!this._hasWrapped) this._wrapBoat();
        this._updateTentacles(dt);
    }

    public setupDebug(folder: FolderApi): void {
        const tentaclesFolder = folder.addFolder({ title: 'Tentacles Model', expanded: false });
        tentaclesFolder.addBinding(this, 'activeCount', {
            readonly: true,
            format: (value: number) => value.toFixed(0),
        });
        tentaclesFolder.addBinding(this._params, 'length', { min: 2, max: 40, step: 0.5 });
        tentaclesFolder.addBinding(this._params, 'restDepth', { min: 0, max: 10, step: 0.1 });
        tentaclesFolder.addBinding(this._params, 'maxCount', { min: 0, max: TentaclesModel._POOL_SIZE, step: 1 });
        tentaclesFolder.addBinding(this._params, 'firstSpawnDelay', { min: 0, max: 15, step: 0.1 });
        tentaclesFolder.addBinding(this._params, 'minSpawnInterval', { min: 0.5, max: 20, step: 0.1 });
        tentaclesFolder.addBinding(this._params, 'maxSpawnInterval', { min: 0.5, max: 20, step: 0.1 });
        tentaclesFolder.addBinding(this._params, 'minSpawnAngle', { min: 0, max: 180, step: 1 });
        tentaclesFolder.addBinding(this._params, 'maxSpawnAngle', { min: 0, max: 180, step: 1 });
        tentaclesFolder.addBinding(this._params, 'strikeAlong', { min: 0, max: 1, step: 0.01 });
        const motionFolder = tentaclesFolder.addFolder({ title: 'Motion', expanded: false });
        motionFolder.addBinding(this._params, 'riseDuration', { min: 0.2, max: 5, step: 0.05 });
        motionFolder.addBinding(this._params, 'riseOvershoot', { min: 0, max: 3, step: 0.05 });
        motionFolder.addBinding(this._params, 'uncurlDelay', { min: 0, max: 0.9, step: 0.01 });
        motionFolder.addBinding(this._params, 'rearDuration', { min: 0.2, max: 5, step: 0.05 });
        motionFolder.addBinding(this._params, 'rearHold', { min: 0, max: 0.9, step: 0.01 });
        motionFolder.addBinding(this._params, 'slamDuration', { min: 0.1, max: 2, step: 0.05 });
        motionFolder.addBinding(this._params, 'tipLag', { min: 0, max: 0.9, step: 0.01 });
        motionFolder.addBinding(this._params, 'diveDuration', { min: 0.2, max: 5, step: 0.05 });
        motionFolder.addBinding(this._params, 'sinkDuration', { min: 0.2, max: 5, step: 0.05 });
        motionFolder.addBinding(this._params, 'turnRate', { min: 0, max: 360, step: 5 });
        motionFolder.addBinding(this._params, 'trackSpeed', { min: 0, max: 15, step: 0.1 });
        const hitFolder = tentaclesFolder.addFolder({ title: 'Hit', expanded: false });
        hitFolder.addBinding(this._params, 'hitStart', { min: 0, max: 1, step: 0.01 });
        hitFolder.addBinding(this._params, 'hitWidth', { min: 0, max: 5, step: 0.1 });
        hitFolder.addBinding(this._params, 'pushSpeed', { min: 0, max: 15, step: 0.1 });
        const scriptedFolder = tentaclesFolder.addFolder({ title: 'Wreck', expanded: false });
        scriptedFolder.addBinding(this._params, 'wrapLength', { min: 2, max: 30, step: 0.5 });
        scriptedFolder.addBinding(this._params, 'wrapRestDepth', { min: 0, max: 10, step: 0.1 });
        scriptedFolder.addBinding(this._params, 'wrapDistance', { min: 0, max: 15, step: 0.1 });
        scriptedFolder.addBinding(this._params, 'wrapRiseDuration', { min: 0.1, max: 3, step: 0.05 });
        scriptedFolder.addBinding(this._params, 'wrapStagger', { min: 0, max: 1, step: 0.05 });
        scriptedFolder.addBinding(this._params, 'wrapStrikeDuration', { min: 0.05, max: 2, step: 0.05 });
        scriptedFolder.addBinding(this._params, 'wrapSinkDepth', { min: 0, max: 20, step: 0.5 });
    }

    public get tentacles(): readonly Readonly<Tentacle>[] {
        return this._tentacles;
    }

    public get poolSize(): number {
        return TentaclesModel._POOL_SIZE;
    }

    public get bodyShare(): number {
        return TentaclesModel._BODY_SHARE;
    }

    public get activeCount(): number {
        let count = 0;
        for (const tentacle of this._tentacles) {
            if (tentacle.phase !== TentaclePhase.IDLE) count++;
        }
        return count;
    }
}

export default new TentaclesModel();

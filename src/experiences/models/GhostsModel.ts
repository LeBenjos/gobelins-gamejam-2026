import { GhostPhase } from '@/constants/GhostPhase';
import { KrakenPhase } from '@/constants/KrakenPhase';
import { ZoneId } from '@/constants/ZoneId';
import BoatModel from '@/models/BoatModel';
import HullModel from '@/models/HullModel';
import KrakenModel from '@/models/KrakenModel';
import LampModel from '@/models/LampModel';
import ZoneModel from '@/models/ZoneModel';
import AngleUtils from '@/utils/AngleUtils';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

export interface Ghost {
    phase: GhostPhase;
    phaseTime: number;
    x: number;
    z: number;
    heading: number;
    speed: number;
    presence: number;
    exposure: number;
    seed: number;
}

interface GhostsParams {
    maxCount: number;
    firstSpawnDelay: number;
    minSpawnInterval: number;
    maxSpawnInterval: number;
    minGroupSize: number;
    maxGroupSize: number;
    minSpawnDistance: number;
    maxSpawnDistance: number;
    spawnAngle: number;
    watchViewAhead: number;
    watchViewSide: number;
    watchMinSpawnMargin: number;
    watchMaxSpawnMargin: number;
    watchSpawnAngle: number;
    spacing: number;
    appearDuration: number;
    huntSpeed: number;
    lurchAmount: number;
    lurchRate: number;
    wanderAngle: number;
    wanderRate: number;
    turnRate: number;
    hitDistance: number;
    vanishDuration: number;
    radius: number;
    beamTolerance: number;
    minLampPower: number;
    dissolveDuration: number;
    watchDissolveDuration: number;
    exposureRecovery: number;
    exposureSlowdown: number;
}

class GhostsModel {
    private static readonly _POOL_SIZE: number = 8;
    private static readonly _SPAWN_ATTEMPTS: number = 6;
    private static readonly _TURN: number = Math.PI * 2;
    private static readonly _DEFAULT_PARAMS: GhostsParams = {
        maxCount: 6,
        firstSpawnDelay: 2,
        minSpawnInterval: 4,
        maxSpawnInterval: 6,
        minGroupSize: 2,
        maxGroupSize: 3,
        minSpawnDistance: 40,
        maxSpawnDistance: 60,
        spawnAngle: 45,
        watchViewAhead: 18,
        watchViewSide: 22,
        watchMinSpawnMargin: 3,
        watchMaxSpawnMargin: 5,
        watchSpawnAngle: 90,
        spacing: 5,
        appearDuration: 2,
        huntSpeed: 2.2,
        lurchAmount: 0.6,
        lurchRate: 0.6,
        wanderAngle: 15,
        wanderRate: 0.3,
        turnRate: 20,
        hitDistance: 1.8,
        vanishDuration: 1.2,
        radius: 1.5,
        beamTolerance: 3,
        minLampPower: 0.3,
        dissolveDuration: 2.5,
        watchDissolveDuration: 1.2,
        exposureRecovery: 0.5,
        exposureSlowdown: 0.8,
    };

    private readonly _params: GhostsParams = { ...GhostsModel._DEFAULT_PARAMS };
    private readonly _ghosts: Ghost[] = Array.from({ length: GhostsModel._POOL_SIZE }, () => ({
        phase: GhostPhase.IDLE,
        phaseTime: 0,
        x: 0,
        z: 0,
        heading: 0,
        speed: 0,
        presence: 0,
        exposure: 0,
        seed: 0,
    }));
    private _spawnTime = GhostsModel._DEFAULT_PARAMS.firstSpawnDelay;

    public reset(): void {
        for (const ghost of this._ghosts) ghost.phase = GhostPhase.IDLE;
        this._spawnTime = this._params.firstSpawnDelay;
    }

    private _updateSpawn(dt: number): void {
        const { firstSpawnDelay, minSpawnInterval, maxSpawnInterval, minGroupSize, maxGroupSize } = this._params;
        if (!this._isHaunted()) {
            this._spawnTime = firstSpawnDelay;
            return;
        }
        this._spawnTime -= dt;
        if (this._spawnTime > 0) return;
        this._spawnTime = MathUtils.randFloat(minSpawnInterval, maxSpawnInterval);
        const groupSize = MathUtils.randInt(minGroupSize, maxGroupSize);
        for (let index = 0; index < groupSize; index++) {
            if (this.activeCount >= this._params.maxCount) return;
            const ghost = this._ghosts.find((candidate) => candidate.phase === GhostPhase.IDLE);
            if (!ghost) return;
            this._spawn(ghost);
        }
    }

    private _isHaunted(): boolean {
        return ZoneModel.currentZone === ZoneId.GHOSTS || KrakenModel.phase === KrakenPhase.WATCH;
    }

    private _spawn(ghost: Ghost): void {
        for (let attempt = 0; attempt < GhostsModel._SPAWN_ATTEMPTS; attempt++) {
            this._placeAhead(ghost);
            if (!this._isCrowded(ghost)) break;
        }
        ghost.heading = Math.atan2(BoatModel.x - ghost.x, BoatModel.z - ghost.z);
        ghost.speed = 0;
        ghost.presence = 0;
        ghost.exposure = 0;
        ghost.seed = Math.random();
        this._setPhase(ghost, GhostPhase.HUNT);
    }

    private _placeAhead(ghost: Ghost): void {
        const { minSpawnDistance, maxSpawnDistance, spawnAngle, watchSpawnAngle } = this._params;
        const isWatched = KrakenModel.phase === KrakenPhase.WATCH;
        const angle = isWatched ? watchSpawnAngle : spawnAngle;
        const relativeBearing = MathUtils.degToRad(MathUtils.randFloatSpread(2 * angle));
        const bearing = BoatModel.heading + relativeBearing;
        const distance = isWatched
            ? this._getOffViewDistance(relativeBearing)
            : MathUtils.randFloat(minSpawnDistance, maxSpawnDistance);
        ghost.x = BoatModel.x + Math.sin(bearing) * distance;
        ghost.z = BoatModel.z + Math.cos(bearing) * distance;
    }

    private _getOffViewDistance(relativeBearing: number): number {
        const { watchViewAhead, watchViewSide, watchMinSpawnMargin, watchMaxSpawnMargin } = this._params;
        const side = Math.abs(Math.sin(relativeBearing));
        const ahead = Math.cos(relativeBearing);
        const toSide = side > 0 ? watchViewSide / side : Infinity;
        const toTop = ahead > 0 ? watchViewAhead / ahead : Infinity;
        return Math.min(toSide, toTop) + MathUtils.randFloat(watchMinSpawnMargin, watchMaxSpawnMargin);
    }

    private _isCrowded(ghost: Ghost): boolean {
        for (const other of this._ghosts) {
            if (other === ghost || other.phase === GhostPhase.IDLE) continue;
            if (Math.hypot(other.x - ghost.x, other.z - ghost.z) < this._params.spacing) return true;
        }
        return false;
    }

    private _setPhase(ghost: Ghost, phase: GhostPhase): void {
        ghost.phase = phase;
        ghost.phaseTime = 0;
    }

    private _updateGhost(ghost: Ghost, dt: number): void {
        ghost.phaseTime += dt;
        if (ghost.phase !== GhostPhase.VANISH && this._isOutOfLampReach(ghost)) {
            this._setPhase(ghost, GhostPhase.VANISH);
        }
        this._updateExposure(ghost, dt);
        switch (ghost.phase) {
            case GhostPhase.HUNT:
                this._updateHunt(ghost, dt);
                break;
            case GhostPhase.VANISH:
                this._updateVanish(ghost, dt);
                break;
        }
    }

    private _updateExposure(ghost: Ghost, dt: number): void {
        if (ghost.phase === GhostPhase.VANISH) return;
        const change = this._isLit(ghost)
            ? ghost.presence / this._getDissolveDuration()
            : -this._params.exposureRecovery;
        ghost.exposure = MathUtils.clamp(ghost.exposure + change * dt, 0, 1);
        if (ghost.exposure >= 1) this._setPhase(ghost, GhostPhase.VANISH);
    }

    private _getDissolveDuration(): number {
        const { dissolveDuration, watchDissolveDuration } = this._params;
        return KrakenModel.phase === KrakenPhase.WATCH ? watchDissolveDuration : dissolveDuration;
    }

    private _isOutOfLampReach(ghost: Ghost): boolean {
        const bearing = Math.atan2(ghost.x - BoatModel.x, ghost.z - BoatModel.z);
        return Math.abs(AngleUtils.Wrap(bearing - BoatModel.heading)) > LampModel.maxAngleFromHeading;
    }

    private _isLit(ghost: Ghost): boolean {
        const { minLampPower, radius, beamTolerance } = this._params;
        if (LampModel.power < minLampPower) return false;
        const deltaX = ghost.x - LampModel.pivotX;
        const deltaZ = ghost.z - LampModel.pivotZ;
        const distance = Math.hypot(deltaX, deltaZ);
        if (distance > LampModel.reach + radius) return false;
        const offset = Math.abs(AngleUtils.Wrap(Math.atan2(deltaX, deltaZ) - LampModel.angle));
        return offset <= LampModel.coneAngle + Math.atan2(radius, distance) + MathUtils.degToRad(beamTolerance);
    }

    private _updateHunt(ghost: Ghost, dt: number): void {
        const { huntSpeed, lurchAmount, lurchRate, wanderAngle, wanderRate, hitDistance } = this._params;
        this._fadeIn(ghost, dt);
        const offset = ghost.seed * GhostsModel._TURN;
        const wander =
            MathUtils.degToRad(wanderAngle) * Math.sin(ghost.phaseTime * wanderRate * GhostsModel._TURN + offset);
        const lurch = 1 + lurchAmount * Math.sin(ghost.phaseTime * lurchRate * GhostsModel._TURN + offset);
        this._steer(ghost, Math.atan2(BoatModel.x - ghost.x, BoatModel.z - ghost.z) + wander, dt);
        this._move(ghost, huntSpeed * lurch, dt);
        if (Math.hypot(BoatModel.x - ghost.x, BoatModel.z - ghost.z) > hitDistance) return;
        HullModel.hit();
        this._setPhase(ghost, GhostPhase.VANISH);
    }

    private _updateVanish(ghost: Ghost, dt: number): void {
        this._move(ghost, ghost.speed, dt);
        ghost.presence = Math.max(0, ghost.presence - dt / this._params.vanishDuration);
        if (ghost.presence <= 0) this._setPhase(ghost, GhostPhase.IDLE);
    }

    private _fadeIn(ghost: Ghost, dt: number): void {
        ghost.presence = Math.min(1, ghost.presence + dt / this._params.appearDuration);
    }

    private _steer(ghost: Ghost, targetHeading: number, dt: number): void {
        const maxTurn = MathUtils.degToRad(this._params.turnRate) * dt;
        const turn = AngleUtils.Wrap(targetHeading - ghost.heading);
        ghost.heading += MathUtils.clamp(turn, -maxTurn, maxTurn);
    }

    private _move(ghost: Ghost, speed: number, dt: number): void {
        ghost.speed = speed;
        const step = speed * (1 - ghost.exposure * this._params.exposureSlowdown) * dt;
        ghost.x += Math.sin(ghost.heading) * step;
        ghost.z += Math.cos(ghost.heading) * step;
    }

    private _separate(): void {
        const { spacing } = this._params;
        for (let first = 0; first < this._ghosts.length; first++) {
            const ghost = this._ghosts[first];
            if (!ghost || ghost.phase === GhostPhase.IDLE) continue;
            for (let second = first + 1; second < this._ghosts.length; second++) {
                const other = this._ghosts[second];
                if (!other || other.phase === GhostPhase.IDLE) continue;
                const deltaX = other.x - ghost.x;
                const deltaZ = other.z - ghost.z;
                const distance = Math.hypot(deltaX, deltaZ);
                if (distance >= spacing || distance === 0) continue;
                const push = (spacing - distance) / (2 * distance);
                ghost.x -= deltaX * push;
                ghost.z -= deltaZ * push;
                other.x += deltaX * push;
                other.z += deltaZ * push;
            }
        }
    }

    public update(dt: number): void {
        this._updateSpawn(dt);
        for (const ghost of this._ghosts) {
            if (ghost.phase !== GhostPhase.IDLE) this._updateGhost(ghost, dt);
        }
        this._separate();
    }

    public dismiss(dt: number): void {
        for (const ghost of this._ghosts) {
            if (ghost.phase === GhostPhase.IDLE) continue;
            if (ghost.phase !== GhostPhase.VANISH) this._setPhase(ghost, GhostPhase.VANISH);
            this._updateGhost(ghost, dt);
        }
    }

    public setupDebug(folder: FolderApi): void {
        const ghostsFolder = folder.addFolder({ title: 'Ghosts Model', expanded: false });
        ghostsFolder.addBinding(this, 'activeCount', { readonly: true, format: (value: number) => value.toFixed(0) });
        ghostsFolder.addBinding(this._params, 'maxCount', { min: 0, max: GhostsModel._POOL_SIZE, step: 1 });
        ghostsFolder.addBinding(this._params, 'firstSpawnDelay', { min: 0, max: 20, step: 0.5 });
        ghostsFolder.addBinding(this._params, 'minSpawnInterval', { min: 0.5, max: 30, step: 0.5 });
        ghostsFolder.addBinding(this._params, 'maxSpawnInterval', { min: 0.5, max: 30, step: 0.5 });
        ghostsFolder.addBinding(this._params, 'minGroupSize', { min: 1, max: GhostsModel._POOL_SIZE, step: 1 });
        ghostsFolder.addBinding(this._params, 'maxGroupSize', { min: 1, max: GhostsModel._POOL_SIZE, step: 1 });
        ghostsFolder.addBinding(this._params, 'minSpawnDistance', { min: 5, max: 150, step: 1 });
        ghostsFolder.addBinding(this._params, 'maxSpawnDistance', { min: 5, max: 150, step: 1 });
        ghostsFolder.addBinding(this._params, 'spawnAngle', { min: 0, max: 180, step: 1 });
        ghostsFolder.addBinding(this._params, 'watchViewAhead', { min: 5, max: 100, step: 0.5 });
        ghostsFolder.addBinding(this._params, 'watchViewSide', { min: 5, max: 100, step: 0.5 });
        ghostsFolder.addBinding(this._params, 'watchMinSpawnMargin', { min: 0, max: 20, step: 0.5 });
        ghostsFolder.addBinding(this._params, 'watchMaxSpawnMargin', { min: 0, max: 20, step: 0.5 });
        ghostsFolder.addBinding(this._params, 'watchSpawnAngle', { min: 0, max: 180, step: 1 });
        ghostsFolder.addBinding(this._params, 'spacing', { min: 0, max: 20, step: 0.5 });
        ghostsFolder.addBinding(this._params, 'appearDuration', { min: 0.1, max: 10, step: 0.1 });
        ghostsFolder.addBinding(this._params, 'huntSpeed', { min: 0, max: 10, step: 0.1 });
        ghostsFolder.addBinding(this._params, 'lurchAmount', { min: 0, max: 1, step: 0.05 });
        ghostsFolder.addBinding(this._params, 'lurchRate', { min: 0, max: 3, step: 0.05 });
        ghostsFolder.addBinding(this._params, 'wanderAngle', { min: 0, max: 90, step: 1 });
        ghostsFolder.addBinding(this._params, 'wanderRate', { min: 0, max: 3, step: 0.05 });
        ghostsFolder.addBinding(this._params, 'turnRate', { min: 0, max: 180, step: 1 });
        ghostsFolder.addBinding(this._params, 'hitDistance', { min: 0.5, max: 10, step: 0.1 });
        ghostsFolder.addBinding(this._params, 'vanishDuration', { min: 0.1, max: 5, step: 0.1 });
        ghostsFolder.addBinding(this._params, 'radius', { min: 0.5, max: 10, step: 0.1 });
        ghostsFolder.addBinding(this._params, 'beamTolerance', { min: 0, max: 30, step: 0.5 });
        ghostsFolder.addBinding(this._params, 'minLampPower', { min: 0, max: 1, step: 0.01 });
        ghostsFolder.addBinding(this._params, 'dissolveDuration', { min: 0.1, max: 10, step: 0.1 });
        ghostsFolder.addBinding(this._params, 'watchDissolveDuration', { min: 0.1, max: 10, step: 0.1 });
        ghostsFolder.addBinding(this._params, 'exposureRecovery', { min: 0, max: 5, step: 0.05 });
        ghostsFolder.addBinding(this._params, 'exposureSlowdown', { min: 0, max: 1, step: 0.05 });
    }

    public get ghosts(): readonly Readonly<Ghost>[] {
        return this._ghosts;
    }

    public get activeCount(): number {
        let count = 0;
        for (const ghost of this._ghosts) {
            if (ghost.phase !== GhostPhase.IDLE) count++;
        }
        return count;
    }
}

export default new GhostsModel();

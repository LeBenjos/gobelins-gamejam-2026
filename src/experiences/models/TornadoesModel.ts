import { TornadoPhase } from '@/constants/TornadoPhase';
import { ZoneId } from '@/constants/ZoneId';
import BoatModel from '@/models/BoatModel';
import HullModel from '@/models/HullModel';
import ZoneModel from '@/models/ZoneModel';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

export interface Tornado {
    phase: TornadoPhase;
    phaseTime: number;
    x: number;
    z: number;
    heading: number;
    presence: number;
    hasHit: boolean;
    seed: number;
}

interface TornadoesParams {
    maxCount: number;
    firstSpawnDelay: number;
    minSpawnInterval: number;
    maxSpawnInterval: number;
    minSpawnDistance: number;
    maxSpawnDistance: number;
    minSpawnAngle: number;
    maxSpawnAngle: number;
    maxMiss: number;
    speed: number;
    wanderAngle: number;
    wanderRate: number;
    appearDuration: number;
    vanishDuration: number;
    vanishDistance: number;
    pullRadius: number;
    pull: number;
    swirl: number;
    hitRadius: number;
    throwSpeed: number;
    throwSpin: number;
}

class TornadoesModel {
    private static readonly _POOL_SIZE: number = 3;
    private static readonly _TURN: number = Math.PI * 2;
    private static readonly _MIN_SPEED_GAP: number = 0.001;
    private static readonly _DEFAULT_PARAMS: TornadoesParams = {
        maxCount: 2,
        firstSpawnDelay: 4,
        minSpawnInterval: 8,
        maxSpawnInterval: 12,
        minSpawnDistance: 40,
        maxSpawnDistance: 55,
        minSpawnAngle: 20,
        maxSpawnAngle: 50,
        maxMiss: 6,
        speed: 3,
        wanderAngle: 20,
        wanderRate: 0.15,
        appearDuration: 2.5,
        vanishDuration: 2,
        vanishDistance: 70,
        pullRadius: 12,
        pull: 2,
        swirl: 3,
        hitRadius: 3,
        throwSpeed: 7,
        throwSpin: 120,
    };

    private readonly _params: TornadoesParams = { ...TornadoesModel._DEFAULT_PARAMS };
    private readonly _tornadoes: Tornado[] = Array.from({ length: TornadoesModel._POOL_SIZE }, () => ({
        phase: TornadoPhase.IDLE,
        phaseTime: 0,
        x: 0,
        z: 0,
        heading: 0,
        presence: 0,
        hasHit: false,
        seed: 0,
    }));
    private _spawnTime = TornadoesModel._DEFAULT_PARAMS.firstSpawnDelay;

    public reset(): void {
        for (const tornado of this._tornadoes) tornado.phase = TornadoPhase.IDLE;
        this._spawnTime = this._params.firstSpawnDelay;
    }

    private _updateSpawn(dt: number): void {
        const { firstSpawnDelay, minSpawnInterval, maxSpawnInterval, maxCount } = this._params;
        if (ZoneModel.currentZone !== ZoneId.TYPHOON) {
            this._spawnTime = firstSpawnDelay;
            return;
        }
        this._spawnTime -= dt;
        if (this._spawnTime > 0) return;
        this._spawnTime = MathUtils.randFloat(minSpawnInterval, maxSpawnInterval);
        if (this.activeCount >= maxCount) return;
        const tornado = this._tornadoes.find((candidate) => candidate.phase === TornadoPhase.IDLE);
        if (tornado) this._spawn(tornado);
    }

    private _spawn(tornado: Tornado): void {
        const { minSpawnDistance, maxSpawnDistance, minSpawnAngle, maxSpawnAngle } = this._params;
        const side = Math.random() < 0.5 ? -1 : 1;
        const bearing =
            BoatModel.heading + side * MathUtils.degToRad(MathUtils.randFloat(minSpawnAngle, maxSpawnAngle));
        const distance = MathUtils.randFloat(minSpawnDistance, maxSpawnDistance);
        tornado.x = BoatModel.x + Math.sin(bearing) * distance;
        tornado.z = BoatModel.z + Math.cos(bearing) * distance;
        tornado.heading = this._getInterceptHeading(tornado);
        tornado.presence = 0;
        tornado.hasHit = false;
        tornado.seed = Math.random();
        this._setPhase(tornado, TornadoPhase.ROAM);
    }

    private _getInterceptHeading(tornado: Tornado): number {
        const miss = MathUtils.randFloatSpread(2 * this._params.maxMiss);
        const offsetX = BoatModel.x + Math.sin(BoatModel.heading) * miss - tornado.x;
        const offsetZ = BoatModel.z + Math.cos(BoatModel.heading) * miss - tornado.z;
        const time = this._getInterceptTime(offsetX, offsetZ);
        return Math.atan2(offsetX + BoatModel.velocityX * time, offsetZ + BoatModel.velocityZ * time);
    }

    private _getInterceptTime(offsetX: number, offsetZ: number): number {
        const { speed } = this._params;
        const a = BoatModel.velocityX ** 2 + BoatModel.velocityZ ** 2 - speed ** 2;
        const b = 2 * (offsetX * BoatModel.velocityX + offsetZ * BoatModel.velocityZ);
        const c = offsetX ** 2 + offsetZ ** 2;
        if (Math.abs(a) < TornadoesModel._MIN_SPEED_GAP) return b < 0 ? -c / b : 0;
        const discriminant = b * b - 4 * a * c;
        if (discriminant < 0) return 0;
        const root = Math.sqrt(discriminant);
        const first = (-b - root) / (2 * a);
        const second = (-b + root) / (2 * a);
        const earliest = Math.min(first, second);
        if (earliest > 0) return earliest;
        return Math.max(first, second, 0);
    }

    private _setPhase(tornado: Tornado, phase: TornadoPhase): void {
        tornado.phase = phase;
        tornado.phaseTime = 0;
    }

    private _updateTornado(tornado: Tornado, dt: number): void {
        tornado.phaseTime += dt;
        this._move(tornado, dt);
        if (tornado.phase === TornadoPhase.VANISH) {
            tornado.presence = Math.max(0, tornado.presence - dt / this._params.vanishDuration);
            if (tornado.presence <= 0) this._setPhase(tornado, TornadoPhase.IDLE);
            return;
        }
        tornado.presence = Math.min(1, tornado.presence + dt / this._params.appearDuration);
        const distance = Math.hypot(BoatModel.x - tornado.x, BoatModel.z - tornado.z);
        if (distance > this._params.vanishDistance) this._setPhase(tornado, TornadoPhase.VANISH);
        else if (!tornado.hasHit) this._affectBoat(tornado, distance, dt);
    }

    private _move(tornado: Tornado, dt: number): void {
        const { speed, wanderAngle, wanderRate } = this._params;
        const offset = tornado.seed * TornadoesModel._TURN;
        const wander =
            MathUtils.degToRad(wanderAngle) * Math.sin(tornado.phaseTime * wanderRate * TornadoesModel._TURN + offset);
        tornado.x += Math.sin(tornado.heading + wander) * speed * dt;
        tornado.z += Math.cos(tornado.heading + wander) * speed * dt;
    }

    private _affectBoat(tornado: Tornado, distance: number, dt: number): void {
        const { pullRadius, pull, swirl, hitRadius } = this._params;
        if (distance >= pullRadius) return;
        if (distance <= hitRadius) {
            this._throwBoat(tornado, distance);
            return;
        }
        const deltaX = tornado.x - BoatModel.x;
        const deltaZ = tornado.z - BoatModel.z;
        const strength = ((pullRadius - distance) / (pullRadius - hitRadius)) ** 2 * tornado.presence;
        BoatModel.drift(
            ((deltaX * pull + deltaZ * swirl) / distance) * strength,
            ((deltaZ * pull - deltaX * swirl) / distance) * strength,
            0,
            dt
        );
    }

    private _throwBoat(tornado: Tornado, distance: number): void {
        const { throwSpeed, throwSpin } = this._params;
        const outwardX = distance > 0 ? (BoatModel.x - tornado.x) / distance : Math.cos(BoatModel.heading);
        const outwardZ = distance > 0 ? (BoatModel.z - tornado.z) / distance : -Math.sin(BoatModel.heading);
        const side = Math.sign(outwardX * Math.cos(BoatModel.heading) - outwardZ * Math.sin(BoatModel.heading)) || 1;
        tornado.hasHit = true;
        HullModel.hit();
        BoatModel.push(outwardX * throwSpeed, outwardZ * throwSpeed, -side * MathUtils.degToRad(throwSpin));
    }

    public update(dt: number): void {
        this._updateSpawn(dt);
        for (const tornado of this._tornadoes) {
            if (tornado.phase !== TornadoPhase.IDLE) this._updateTornado(tornado, dt);
        }
    }

    public dismiss(dt: number): void {
        for (const tornado of this._tornadoes) {
            if (tornado.phase === TornadoPhase.IDLE) continue;
            if (tornado.phase !== TornadoPhase.VANISH) this._setPhase(tornado, TornadoPhase.VANISH);
            this._updateTornado(tornado, dt);
        }
    }

    public setupDebug(folder: FolderApi): void {
        const tornadoesFolder = folder.addFolder({ title: 'Tornadoes Model', expanded: false });
        tornadoesFolder.addBinding(this, 'activeCount', {
            readonly: true,
            format: (value: number) => value.toFixed(0),
        });
        tornadoesFolder.addBinding(this._params, 'maxCount', { min: 0, max: TornadoesModel._POOL_SIZE, step: 1 });
        tornadoesFolder.addBinding(this._params, 'firstSpawnDelay', { min: 0, max: 30, step: 0.5 });
        tornadoesFolder.addBinding(this._params, 'minSpawnInterval', { min: 1, max: 60, step: 0.5 });
        tornadoesFolder.addBinding(this._params, 'maxSpawnInterval', { min: 1, max: 60, step: 0.5 });
        tornadoesFolder.addBinding(this._params, 'minSpawnDistance', { min: 5, max: 150, step: 1 });
        tornadoesFolder.addBinding(this._params, 'maxSpawnDistance', { min: 5, max: 150, step: 1 });
        tornadoesFolder.addBinding(this._params, 'minSpawnAngle', { min: 0, max: 90, step: 1 });
        tornadoesFolder.addBinding(this._params, 'maxSpawnAngle', { min: 0, max: 90, step: 1 });
        tornadoesFolder.addBinding(this._params, 'maxMiss', { min: 0, max: 30, step: 0.5 });
        tornadoesFolder.addBinding(this._params, 'speed', { min: 0, max: 15, step: 0.1 });
        tornadoesFolder.addBinding(this._params, 'wanderAngle', { min: 0, max: 90, step: 1 });
        tornadoesFolder.addBinding(this._params, 'wanderRate', { min: 0, max: 2, step: 0.01 });
        tornadoesFolder.addBinding(this._params, 'appearDuration', { min: 0.1, max: 10, step: 0.1 });
        tornadoesFolder.addBinding(this._params, 'vanishDuration', { min: 0.1, max: 10, step: 0.1 });
        tornadoesFolder.addBinding(this._params, 'vanishDistance', { min: 10, max: 200, step: 1 });
        tornadoesFolder.addBinding(this._params, 'pullRadius', { min: 0, max: 40, step: 0.5 });
        tornadoesFolder.addBinding(this._params, 'pull', { min: 0, max: 20, step: 0.1 });
        tornadoesFolder.addBinding(this._params, 'swirl', { min: 0, max: 20, step: 0.1 });
        tornadoesFolder.addBinding(this._params, 'hitRadius', { min: 0.5, max: 15, step: 0.1 });
        tornadoesFolder.addBinding(this._params, 'throwSpeed', { min: 0, max: 30, step: 0.5 });
        tornadoesFolder.addBinding(this._params, 'throwSpin', { min: 0, max: 720, step: 5 });
    }

    public get tornadoes(): readonly Readonly<Tornado>[] {
        return this._tornadoes;
    }

    public get activeCount(): number {
        let count = 0;
        for (const tornado of this._tornadoes) {
            if (tornado.phase !== TornadoPhase.IDLE) count++;
        }
        return count;
    }

    public get hitRadius(): number {
        return this._params.hitRadius;
    }
}

export default new TornadoesModel();

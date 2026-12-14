import BoatModel from '@/models/BoatModel';
import HullModel from '@/models/HullModel';
import { Action } from '@benjos/cookware';
import type { FolderApi } from 'tweakpane';

interface RocksParams {
    hitboxFactor: number;
    bounce: number;
    speedKeptRatio: number;
}

interface TestRock {
    x: number;
    z: number;
    size: number;
    rotation: number;
}

class RocksModel {
    private static readonly _MAX_COUNT: number = 320;
    private static readonly _MIN_CONTACT_DISTANCE: number = 1e-6;
    private static readonly _TEST_ROCKS: readonly TestRock[] = [
        { x: 0, z: 25, size: 3, rotation: 0 },
        { x: -6, z: 40, size: 2.5, rotation: 0.6 },
        { x: 5, z: 55, size: 4, rotation: 0.3 },
        { x: -2, z: 70, size: 1.5, rotation: 1.1 },
        { x: 10, z: 20, size: 3.5, rotation: 0.8 },
    ];
    private static readonly _DEFAULT_PARAMS: RocksParams = {
        hitboxFactor: 1,
        bounce: 0.4,
        speedKeptRatio: 0.5,
    };

    private readonly _params: RocksParams = { ...RocksModel._DEFAULT_PARAMS };
    private readonly _xs = new Float64Array(RocksModel._MAX_COUNT);
    private readonly _zs = new Float64Array(RocksModel._MAX_COUNT);
    private readonly _sizes = new Float64Array(RocksModel._MAX_COUNT);
    private readonly _rotations = new Float64Array(RocksModel._MAX_COUNT);
    private _count = 0;
    public readonly onChange = new Action();

    public reset(): void {
        this._count = 0;
        for (const { x, z, size, rotation } of RocksModel._TEST_ROCKS) this._add(x, z, size, rotation);
        this.onChange.execute();
    }

    private _add(x: number, z: number, size: number, rotation: number): void {
        if (this._count >= RocksModel._MAX_COUNT) throw new Error('[RocksModel]: the rock pool is full');
        this._xs[this._count] = x;
        this._zs[this._count] = z;
        this._sizes[this._count] = size;
        this._rotations[this._count] = rotation;
        this._count++;
    }

    private _collideBoat(): void {
        let hasHitRock = false;
        for (let index = 0; index < this._count; index++) {
            if (this._collideRock(index)) hasHitRock = true;
        }
        if (hasHitRock && HullModel.hit()) BoatModel.slowDown(this._params.speedKeptRatio);
    }

    private _collideRock(index: number): boolean {
        const rockX = this.getX(index);
        const rockZ = this.getZ(index);
        const radii = BoatModel.hitboxRadius + this.getRadius(index);
        for (let circleIndex = 0; circleIndex < BoatModel.hitboxCircleCount; circleIndex++) {
            const deltaX = BoatModel.getHitboxCircleX(circleIndex) - rockX;
            const deltaZ = BoatModel.getHitboxCircleZ(circleIndex) - rockZ;
            const distanceSquared = deltaX * deltaX + deltaZ * deltaZ;
            if (distanceSquared >= radii * radii) continue;
            const distance = Math.sqrt(distanceSquared);
            const hasDirection = distance > RocksModel._MIN_CONTACT_DISTANCE;
            BoatModel.bounce(
                hasDirection ? deltaX / distance : 1,
                hasDirection ? deltaZ / distance : 0,
                radii - distance,
                this._params.bounce
            );
            return true;
        }
        return false;
    }

    private _read(values: Float64Array, index: number): number {
        const value = values[index];
        if (value === undefined || index >= this._count) throw new Error(`[RocksModel]: no rock at index ${index}`);
        return value;
    }

    public update(): void {
        this._collideBoat();
    }

    public setupDebug(folder: FolderApi): void {
        const rocksFolder = folder.addFolder({ title: 'Rocks Model', expanded: false });
        rocksFolder.addBinding(this._params, 'hitboxFactor', { min: 0.1, max: 2, step: 0.05 });
        rocksFolder.addBinding(this._params, 'bounce', { min: 0, max: 1, step: 0.01 });
        rocksFolder.addBinding(this._params, 'speedKeptRatio', { min: 0, max: 1, step: 0.01 });
    }

    public getX(index: number): number {
        return this._read(this._xs, index);
    }

    public getZ(index: number): number {
        return this._read(this._zs, index);
    }

    public getSize(index: number): number {
        return this._read(this._sizes, index);
    }

    public getRotation(index: number): number {
        return this._read(this._rotations, index);
    }

    public getRadius(index: number): number {
        return (this.getSize(index) / 2) * this._params.hitboxFactor;
    }

    public get count(): number {
        return this._count;
    }

    public get maxCount(): number {
        return RocksModel._MAX_COUNT;
    }
}

export default new RocksModel();

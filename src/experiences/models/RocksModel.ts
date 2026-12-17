import BoatModel from '@/models/BoatModel';
import HullModel from '@/models/HullModel';
import LevelModel from '@/models/LevelModel';
import { Action } from '@benjos/cookware';
import type { FolderApi } from 'tweakpane';

interface RocksParams {
    hitboxFactor: number;
    bounce: number;
    speedKeptRatio: number;
}

class RocksModel {
    private static readonly _MAX_COUNT: number = 2048;
    private static readonly _CELL_WINDOW_RADIUS: number = 2;
    private static readonly _MAX_LOADED_CELL_COUNT: number = (2 * RocksModel._CELL_WINDOW_RADIUS + 1) ** 2;
    private static readonly _MIN_CONTACT_DISTANCE: number = 1e-6;
    private static readonly _DEFAULT_PARAMS: RocksParams = {
        hitboxFactor: 1,
        bounce: 0.4,
        speedKeptRatio: 0.5,
    };

    private readonly _params: RocksParams = { ...RocksModel._DEFAULT_PARAMS };
    private readonly _xs = new Float64Array(RocksModel._MAX_COUNT);
    private readonly _zs = new Float64Array(RocksModel._MAX_COUNT);
    private readonly _sizes = new Float64Array(RocksModel._MAX_COUNT);
    private readonly _heights = new Float64Array(RocksModel._MAX_COUNT);
    private readonly _rotations = new Float64Array(RocksModel._MAX_COUNT);
    private readonly _tiltXs = new Float64Array(RocksModel._MAX_COUNT);
    private readonly _tiltZs = new Float64Array(RocksModel._MAX_COUNT);
    private readonly _cellXs = new Int32Array(RocksModel._MAX_COUNT);
    private readonly _cellZs = new Int32Array(RocksModel._MAX_COUNT);
    private readonly _loadedCellXs = new Int32Array(RocksModel._MAX_LOADED_CELL_COUNT);
    private readonly _loadedCellZs = new Int32Array(RocksModel._MAX_LOADED_CELL_COUNT);
    private _count = 0;
    private _loadedCellCount = 0;
    private _centerCellX = 0;
    private _centerCellZ = 0;
    private _isTouchingBoat = false;
    public readonly onChange = new Action();
    public readonly onBoatCollide = new Action();

    private static _Read(values: Float64Array | Int32Array, index: number, count: number): number {
        const value = values[index];
        if (value === undefined || index >= count) throw new Error(`[RocksModel]: no value at index ${index}`);
        return value;
    }

    public reset(): void {
        this._count = 0;
        this._loadedCellCount = 0;
        this._isTouchingBoat = false;
        this._centerCellX = this._getBoatCellX();
        this._centerCellZ = this._getBoatCellZ();
        this._loadCellWindow();
        this.onChange.execute();
    }

    private _getBoatCellX(): number {
        return Math.floor(BoatModel.x / LevelModel.cellSize);
    }

    private _getBoatCellZ(): number {
        return Math.floor(BoatModel.z / LevelModel.cellSize);
    }

    private _isInCellWindow(cellX: number, cellZ: number): boolean {
        return (
            Math.abs(cellX - this._centerCellX) <= RocksModel._CELL_WINDOW_RADIUS &&
            Math.abs(cellZ - this._centerCellZ) <= RocksModel._CELL_WINDOW_RADIUS
        );
    }

    private _isCellLoaded(cellX: number, cellZ: number): boolean {
        for (let index = 0; index < this._loadedCellCount; index++) {
            if (this._loadedCellXs[index] === cellX && this._loadedCellZs[index] === cellZ) return true;
        }
        return false;
    }

    private _updateCellWindow(): boolean {
        const cellX = this._getBoatCellX();
        const cellZ = this._getBoatCellZ();
        if (cellX === this._centerCellX && cellZ === this._centerCellZ) return false;
        this._centerCellX = cellX;
        this._centerCellZ = cellZ;
        this._unloadCellsOutsideWindow();
        this._loadCellWindow();
        return true;
    }

    private _unloadCellsOutsideWindow(): void {
        for (let index = this._loadedCellCount - 1; index >= 0; index--) {
            const cellX = RocksModel._Read(this._loadedCellXs, index, this._loadedCellCount);
            const cellZ = RocksModel._Read(this._loadedCellZs, index, this._loadedCellCount);
            if (this._isInCellWindow(cellX, cellZ)) continue;
            this._unloadCell(cellX, cellZ);
            const lastIndex = --this._loadedCellCount;
            this._loadedCellXs[index] = RocksModel._Read(this._loadedCellXs, lastIndex, lastIndex + 1);
            this._loadedCellZs[index] = RocksModel._Read(this._loadedCellZs, lastIndex, lastIndex + 1);
        }
    }

    private _loadCellWindow(): void {
        const radius = RocksModel._CELL_WINDOW_RADIUS;
        for (let cellX = this._centerCellX - radius; cellX <= this._centerCellX + radius; cellX++) {
            for (let cellZ = this._centerCellZ - radius; cellZ <= this._centerCellZ + radius; cellZ++) {
                if (!this._isCellLoaded(cellX, cellZ)) this._loadCell(cellX, cellZ);
            }
        }
    }

    private _loadCell(cellX: number, cellZ: number): void {
        const count = LevelModel.generateCellRocks(cellX, cellZ);
        for (let index = 0; index < count; index++) this._addCellRock(index, cellX, cellZ);
        this._loadedCellXs[this._loadedCellCount] = cellX;
        this._loadedCellZs[this._loadedCellCount] = cellZ;
        this._loadedCellCount++;
    }

    private _unloadCell(cellX: number, cellZ: number): void {
        let index = 0;
        while (index < this._count) {
            if (this._cellXs[index] !== cellX || this._cellZs[index] !== cellZ) {
                index++;
                continue;
            }
            this._moveLastRockTo(index);
        }
    }

    private _addCellRock(cellRockIndex: number, cellX: number, cellZ: number): void {
        if (this._count >= RocksModel._MAX_COUNT) throw new Error('[RocksModel]: the rock pool is full');
        this._xs[this._count] = LevelModel.getCellRockX(cellRockIndex);
        this._zs[this._count] = LevelModel.getCellRockZ(cellRockIndex);
        this._sizes[this._count] = LevelModel.getCellRockSize(cellRockIndex);
        this._heights[this._count] = LevelModel.getCellRockHeight(cellRockIndex);
        this._rotations[this._count] = LevelModel.getCellRockRotation(cellRockIndex);
        this._tiltXs[this._count] = LevelModel.getCellRockTiltX(cellRockIndex);
        this._tiltZs[this._count] = LevelModel.getCellRockTiltZ(cellRockIndex);
        this._cellXs[this._count] = cellX;
        this._cellZs[this._count] = cellZ;
        this._count++;
    }

    private _moveLastRockTo(index: number): void {
        const lastIndex = --this._count;
        this._xs[index] = RocksModel._Read(this._xs, lastIndex, lastIndex + 1);
        this._zs[index] = RocksModel._Read(this._zs, lastIndex, lastIndex + 1);
        this._sizes[index] = RocksModel._Read(this._sizes, lastIndex, lastIndex + 1);
        this._heights[index] = RocksModel._Read(this._heights, lastIndex, lastIndex + 1);
        this._rotations[index] = RocksModel._Read(this._rotations, lastIndex, lastIndex + 1);
        this._tiltXs[index] = RocksModel._Read(this._tiltXs, lastIndex, lastIndex + 1);
        this._tiltZs[index] = RocksModel._Read(this._tiltZs, lastIndex, lastIndex + 1);
        this._cellXs[index] = RocksModel._Read(this._cellXs, lastIndex, lastIndex + 1);
        this._cellZs[index] = RocksModel._Read(this._cellZs, lastIndex, lastIndex + 1);
    }

    private _collideBoat(): void {
        let hasHitRock = false;
        for (let index = 0; index < this._count; index++) {
            if (this._collideRock(index)) hasHitRock = true;
        }
        if (hasHitRock && !this._isTouchingBoat) this.onBoatCollide.execute();
        this._isTouchingBoat = hasHitRock;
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

    public update(): void {
        if (this._updateCellWindow()) this.onChange.execute();
        this._collideBoat();
    }

    public setupDebug(folder: FolderApi): void {
        const rocksFolder = folder.addFolder({ title: 'Rocks Model', expanded: false });
        rocksFolder.addBinding(this, 'count', { readonly: true, format: (value: number) => value.toFixed(0) });
        rocksFolder.addBinding(this._params, 'hitboxFactor', { min: 0.1, max: 2, step: 0.05 });
        rocksFolder.addBinding(this._params, 'bounce', { min: 0, max: 1, step: 0.01 });
        rocksFolder.addBinding(this._params, 'speedKeptRatio', { min: 0, max: 1, step: 0.01 });
    }

    public getX(index: number): number {
        return RocksModel._Read(this._xs, index, this._count);
    }

    public getZ(index: number): number {
        return RocksModel._Read(this._zs, index, this._count);
    }

    public getSize(index: number): number {
        return RocksModel._Read(this._sizes, index, this._count);
    }

    public getHeight(index: number): number {
        return RocksModel._Read(this._heights, index, this._count);
    }

    public getRotation(index: number): number {
        return RocksModel._Read(this._rotations, index, this._count);
    }

    public getTiltX(index: number): number {
        return RocksModel._Read(this._tiltXs, index, this._count);
    }

    public getTiltZ(index: number): number {
        return RocksModel._Read(this._tiltZs, index, this._count);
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

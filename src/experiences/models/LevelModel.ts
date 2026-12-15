import BoatModel from '@/models/BoatModel';
import LighthouseModel from '@/models/LighthouseModel';
import ZoneModel from '@/models/ZoneModel';
import Rng from '@/tools/Rng';
import { Action } from '@benjos/cookware';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

export interface LevelPoint {
    x: number;
    z: number;
}

interface BranchParams {
    chance: number;
    minLength: number;
    maxLength: number;
    minAmplitude: number;
    maxAmplitude: number;
}

interface DeadEndParams {
    chance: number;
    minLength: number;
    maxLength: number;
    spread: number;
    rockSize: number;
    rockSpacing: number;
    exitWidth: number;
    exitSlope: number;
    exitMinLength: number;
}

interface LevelParams {
    maxHeadingAngle: number;
    corridorWidth: number;
    pathMaxSlope: number;
    pathTurn: number;
    startClearRadius: number;
    lighthouseClearRadius: number;
    rocksPerCell: number;
    rockAttempts: number;
    minRockSize: number;
    maxRockSize: number;
    minRockGap: number;
    branch: BranchParams;
    deadEnd: DeadEndParams;
}

class LevelModel {
    private static readonly _RADIUS: number = 1500;
    private static readonly _PATH_POINT_SPACING: number = 10;
    private static readonly _SECTION_LENGTH: number = 50;
    private static readonly _SECTION_COUNT: number = LevelModel._RADIUS / LevelModel._SECTION_LENGTH;
    private static readonly _POINTS_PER_SECTION: number = LevelModel._SECTION_LENGTH / LevelModel._PATH_POINT_SPACING;
    private static readonly _PATH_POINT_COUNT: number = LevelModel._SECTION_COUNT * LevelModel._POINTS_PER_SECTION + 1;
    private static readonly _CELL_SIZE: number = 50;
    private static readonly _CELL_INDEX_STRIDE: number = 4096;
    private static readonly _MAX_ROCKS_PER_CELL: number = 128;
    private static readonly _BRANCH_SAMPLE_LENGTH: number = 4;
    private static readonly _PATH_SEED_OFFSET: number = 0;
    private static readonly _START_SEED_INDEX: number = 500;
    private static readonly _ROCK_SEED_INDEX: number = 1000;
    private static readonly _DEAD_END_SEED_OFFSET: number = 2000;
    private static readonly _BRANCH_SEED_OFFSET: number = 3000;
    private static readonly _DEFAULT_PARAMS: LevelParams = {
        maxHeadingAngle: 80,
        corridorWidth: 3,
        pathMaxSlope: 6,
        pathTurn: 2.5,
        startClearRadius: 15,
        lighthouseClearRadius: 50,
        rocksPerCell: 22,
        rockAttempts: 130,
        minRockSize: 1.5,
        maxRockSize: 4,
        minRockGap: 1,
        branch: {
            chance: 0.8,
            minLength: 60,
            maxLength: 100,
            minAmplitude: 8,
            maxAmplitude: 18,
        },
        deadEnd: {
            chance: 0.5,
            minLength: 30,
            maxLength: 45,
            spread: 0.6,
            rockSize: 3,
            rockSpacing: 2.6,
            exitWidth: 2.2,
            exitSlope: 1.3,
            exitMinLength: 15,
        },
    };

    private readonly _params: LevelParams = structuredClone(LevelModel._DEFAULT_PARAMS);
    private readonly _rng = new Rng(0);
    private readonly _pathXs = new Float64Array(LevelModel._PATH_POINT_COUNT);
    private readonly _pathZs = new Float64Array(LevelModel._PATH_POINT_COUNT);
    private readonly _branchSides = new Int8Array(LevelModel._SECTION_COUNT);
    private readonly _branchStarts = new Float64Array(LevelModel._SECTION_COUNT);
    private readonly _branchLengths = new Float64Array(LevelModel._SECTION_COUNT);
    private readonly _branchAmplitudes = new Float64Array(LevelModel._SECTION_COUNT);
    private readonly _deadEndSides = new Int8Array(LevelModel._SECTION_COUNT);
    private readonly _deadEndStarts = new Float64Array(LevelModel._SECTION_COUNT);
    private readonly _deadEndLengths = new Float64Array(LevelModel._SECTION_COUNT);
    private readonly _exitStartXs = new Float64Array(LevelModel._SECTION_COUNT);
    private readonly _exitStartZs = new Float64Array(LevelModel._SECTION_COUNT);
    private readonly _exitEndXs = new Float64Array(LevelModel._SECTION_COUNT);
    private readonly _exitEndZs = new Float64Array(LevelModel._SECTION_COUNT);
    private readonly _cellRockXs = new Float64Array(LevelModel._MAX_ROCKS_PER_CELL);
    private readonly _cellRockZs = new Float64Array(LevelModel._MAX_ROCKS_PER_CELL);
    private readonly _cellRockSizes = new Float64Array(LevelModel._MAX_ROCKS_PER_CELL);
    private readonly _cellRockRotations = new Float64Array(LevelModel._MAX_ROCKS_PER_CELL);
    private readonly _point: LevelPoint = { x: 0, z: 0 };
    private readonly _axisPoint: LevelPoint = { x: 0, z: 0 };
    private readonly _segmentStart: LevelPoint = { x: 0, z: 0 };
    private readonly _segmentEnd: LevelPoint = { x: 0, z: 0 };
    private _seed = 0;
    private _startAngle = 0;
    public readonly onGenerate = new Action();
    public readonly onGenerationChange = new Action();

    private static _Read(values: Float64Array | Int8Array, index: number): number {
        const value = values[index];
        if (value === undefined) throw new Error(`[LevelModel]: no value at index ${index}`);
        return value;
    }

    private static _GetSegmentDistance(x: number, z: number, start: LevelPoint, end: LevelPoint): number {
        const segmentX = end.x - start.x;
        const segmentZ = end.z - start.z;
        const lengthSquared = segmentX * segmentX + segmentZ * segmentZ;
        const projection =
            lengthSquared > 0 ? ((x - start.x) * segmentX + (z - start.z) * segmentZ) / lengthSquared : 0;
        const t = MathUtils.clamp(projection, 0, 1);
        return Math.hypot(x - (start.x + segmentX * t), z - (start.z + segmentZ * t));
    }

    public generate(seed: number): void {
        this._seed = seed;
        this._generateStart();
        this._generatePath();
        for (let section = 0; section < LevelModel._SECTION_COUNT; section++) this._generateBranch(section);
        for (let section = 0; section < LevelModel._SECTION_COUNT; section++) this._generateDeadEnd(section);
        this.onGenerate.execute();
    }

    private _generateStart(): void {
        this._rng.reset(Rng.DeriveSeed(this._seed, LevelModel._START_SEED_INDEX));
        this._startAngle = this._rng.range(0, Math.PI * 2);
    }

    private _generatePath(): void {
        const { pathMaxSlope, pathTurn } = this._params;
        let angle = this._startAngle;
        let slope = 0;
        this._setPathPoint(0, angle);
        for (let section = 0; section < LevelModel._SECTION_COUNT; section++) {
            this._rng.reset(Rng.DeriveSeed(this._seed, LevelModel._PATH_SEED_OFFSET + section));
            for (let step = 1; step <= LevelModel._POINTS_PER_SECTION; step++) {
                const index = section * LevelModel._POINTS_PER_SECTION + step;
                const radius = this._getPathPointRadius(index);
                slope = MathUtils.clamp(slope + this._rng.range(-pathTurn, pathTurn), -pathMaxSlope, pathMaxSlope);
                if (radius > 0) angle += slope / radius;
                this._setPathPoint(index, angle);
            }
        }
    }

    private _getPathPointRadius(index: number): number {
        return LevelModel._RADIUS - index * LevelModel._PATH_POINT_SPACING;
    }

    private _setPathPoint(index: number, angle: number): void {
        const radius = this._getPathPointRadius(index);
        this._pathXs[index] = LighthouseModel.x + Math.sin(angle) * radius;
        this._pathZs[index] = LighthouseModel.z + Math.cos(angle) * radius;
    }

    private _generateBranch(section: number): void {
        const { startClearRadius, lighthouseClearRadius, branch } = this._params;
        this._branchSides[section] = 0;
        this._rng.reset(Rng.DeriveSeed(this._seed, LevelModel._BRANCH_SEED_OFFSET + section));
        if (this._rng.next() >= branch.chance) return;
        const maxLength = Math.min(branch.maxLength, 2 * LevelModel._SECTION_LENGTH);
        const start = Math.max(
            startClearRadius,
            section * LevelModel._SECTION_LENGTH + this._rng.range(0, LevelModel._SECTION_LENGTH)
        );
        const length = this._rng.range(Math.min(branch.minLength, maxLength), maxLength);
        const amplitude = this._rng.range(branch.minAmplitude, branch.maxAmplitude);
        const side = this._rng.sign();
        if (start + length > LevelModel._RADIUS - lighthouseClearRadius) return;
        this._branchSides[section] = side;
        this._branchStarts[section] = start;
        this._branchLengths[section] = length;
        this._branchAmplitudes[section] = amplitude;
    }

    private _generateDeadEnd(section: number): void {
        const { deadEnd } = this._params;
        this._deadEndSides[section] = 0;
        if (section < 1 || section > LevelModel._SECTION_COUNT - 3) return;
        this._rng.reset(Rng.DeriveSeed(this._seed, LevelModel._DEAD_END_SEED_OFFSET + section));
        if (this._rng.next() >= deadEnd.chance) return;
        const maxLength = Math.min(deadEnd.maxLength, LevelModel._SECTION_LENGTH);
        this._deadEndStarts[section] =
            section * LevelModel._SECTION_LENGTH + this._rng.range(0, LevelModel._SECTION_LENGTH / 2);
        this._deadEndLengths[section] = this._rng.range(Math.min(deadEnd.minLength, maxLength), maxLength);
        this._deadEndSides[section] = this._rng.sign();
        this._setExit(section);
    }

    private _setExit(section: number): void {
        const { corridorWidth, deadEnd } = this._params;
        const side = LevelModel._Read(this._deadEndSides, section);
        const length = LevelModel._Read(this._deadEndLengths, section);
        const end = LevelModel._Read(this._deadEndStarts, section) + length;
        this.getDeadEndAxisPoint(section, end, this._point);
        this._offsetSideways(this._point, -side * Math.max(0, corridorWidth / 2 - deadEnd.exitWidth / 2));
        this._exitStartXs[section] = this._point.x;
        this._exitStartZs[section] = this._point.z;
        const exitLength = Math.max(deadEnd.exitMinLength, length * deadEnd.spread * deadEnd.exitSlope);
        this.getPathPoint(end + exitLength, this._point);
        this._exitEndXs[section] = this._point.x;
        this._exitEndZs[section] = this._point.z;
    }

    private _offsetSideways(point: LevelPoint, offset: number): void {
        const angle = Math.atan2(point.x - LighthouseModel.x, point.z - LighthouseModel.z);
        point.x += Math.cos(angle) * offset;
        point.z -= Math.sin(angle) * offset;
    }

    private _getProgress(x: number, z: number): number {
        return LevelModel._RADIUS - Math.hypot(x - LighthouseModel.x, z - LighthouseModel.z);
    }

    private _getDistanceToPath(x: number, z: number): number {
        const lastSegment = LevelModel._PATH_POINT_COUNT - 2;
        const center = Math.floor(this._getProgress(x, z) / LevelModel._PATH_POINT_SPACING);
        const first = MathUtils.clamp(center - 1, 0, lastSegment);
        const last = MathUtils.clamp(center + 1, 0, lastSegment);
        let distance = Infinity;
        for (let index = first; index <= last; index++) {
            this._segmentStart.x = LevelModel._Read(this._pathXs, index);
            this._segmentStart.z = LevelModel._Read(this._pathZs, index);
            this._segmentEnd.x = LevelModel._Read(this._pathXs, index + 1);
            this._segmentEnd.z = LevelModel._Read(this._pathZs, index + 1);
            distance = Math.min(distance, LevelModel._GetSegmentDistance(x, z, this._segmentStart, this._segmentEnd));
        }
        return distance;
    }

    private _getDistanceToBranch(section: number, x: number, z: number, range: number): number {
        if (!this.hasBranch(section)) return Infinity;
        const start = this.getBranchStart(section);
        const end = this.getBranchEnd(section);
        const margin = range + LevelModel._Read(this._branchAmplitudes, section);
        const progress = this._getProgress(x, z);
        const to = Math.min(end, progress + margin);
        const from = Math.max(start, progress - margin);
        if (from > to) return Infinity;
        let segmentStartProgress =
            start + Math.floor((from - start) / LevelModel._BRANCH_SAMPLE_LENGTH) * LevelModel._BRANCH_SAMPLE_LENGTH;
        this.getBranchAxisPoint(section, segmentStartProgress, this._segmentStart);
        let distance = Infinity;
        while (segmentStartProgress < to) {
            const segmentEndProgress = Math.min(end, segmentStartProgress + LevelModel._BRANCH_SAMPLE_LENGTH);
            this.getBranchAxisPoint(section, segmentEndProgress, this._segmentEnd);
            distance = Math.min(distance, LevelModel._GetSegmentDistance(x, z, this._segmentStart, this._segmentEnd));
            this._segmentStart.x = this._segmentEnd.x;
            this._segmentStart.z = this._segmentEnd.z;
            segmentStartProgress = segmentEndProgress;
        }
        return distance;
    }

    private _getDistanceToRoutes(x: number, z: number, range: number): number {
        let distance = this._getDistanceToPath(x, z);
        for (let section = 0; section < LevelModel._SECTION_COUNT; section++) {
            distance = Math.min(distance, this._getDistanceToBranch(section, x, z, range));
        }
        return distance;
    }

    private _getDistanceToDeadEnd(section: number, x: number, z: number): number {
        if (!this.hasDeadEnd(section)) return Infinity;
        const progress = this._getProgress(x, z);
        if (progress < this.getDeadEndStart(section) || progress > this.getDeadEndEnd(section)) return Infinity;
        this.getDeadEndAxisPoint(section, progress, this._point);
        return Math.hypot(x - this._point.x, z - this._point.z);
    }

    private _blocksExit(x: number, z: number, radius: number): boolean {
        const clearance = this._params.deadEnd.exitWidth / 2 + radius;
        for (let section = 0; section < LevelModel._SECTION_COUNT; section++) {
            if (!this.hasDeadEnd(section)) continue;
            this.getExitStart(section, this._segmentStart);
            this.getExitEnd(section, this._segmentEnd);
            if (LevelModel._GetSegmentDistance(x, z, this._segmentStart, this._segmentEnd) < clearance) return true;
        }
        return false;
    }

    private _isInCell(x: number, z: number, cellStartX: number, cellStartZ: number): boolean {
        return (
            x >= cellStartX &&
            x < cellStartX + LevelModel._CELL_SIZE &&
            z >= cellStartZ &&
            z < cellStartZ + LevelModel._CELL_SIZE
        );
    }

    private _isRockAllowed(x: number, z: number, reach: number, radius: number): boolean {
        const { corridorWidth, lighthouseClearRadius, startClearRadius } = this._params;
        const distanceToLighthouse = Math.hypot(x - LighthouseModel.x, z - LighthouseModel.z);
        if (distanceToLighthouse > LevelModel._RADIUS || distanceToLighthouse < lighthouseClearRadius + reach) {
            return false;
        }
        if (Math.hypot(x - this.startX, z - this.startZ) < startClearRadius + reach) return false;
        const clearance = corridorWidth / 2 + reach;
        if (this._getDistanceToRoutes(x, z, clearance) < clearance) return false;
        for (let section = 0; section < LevelModel._SECTION_COUNT; section++) {
            if (this._getDistanceToDeadEnd(section, x, z) < clearance) return false;
        }
        return !this._blocksExit(x, z, radius);
    }

    private _overlapsCellRock(x: number, z: number, reach: number, count: number): boolean {
        for (let index = 0; index < count; index++) {
            const gap = reach + LevelModel._Read(this._cellRockSizes, index) * Math.SQRT1_2 + this._params.minRockGap;
            const deltaX = x - LevelModel._Read(this._cellRockXs, index);
            const deltaZ = z - LevelModel._Read(this._cellRockZs, index);
            if (deltaX * deltaX + deltaZ * deltaZ < gap * gap) return true;
        }
        return false;
    }

    private _pushCellRock(count: number, x: number, z: number, size: number): number {
        if (count >= LevelModel._MAX_ROCKS_PER_CELL) throw new Error('[LevelModel]: too many rocks in one cell');
        this._cellRockXs[count] = x;
        this._cellRockZs[count] = z;
        this._cellRockSizes[count] = size;
        this._cellRockRotations[count] = this._rng.range(0, Math.PI / 2);
        return count + 1;
    }

    private _addDeadEndWallRock(
        x: number,
        z: number,
        cellStartX: number,
        cellStartZ: number,
        radius: number,
        count: number
    ): number {
        const { corridorWidth, deadEnd } = this._params;
        const clearance = corridorWidth / 2 + deadEnd.rockSize * Math.SQRT1_2;
        if (!this._isInCell(x, z, cellStartX, cellStartZ)) return count;
        if (this._getDistanceToRoutes(x, z, clearance) < clearance) return count;
        if (this._blocksExit(x, z, radius)) return count;
        return this._pushCellRock(count, x, z, deadEnd.rockSize);
    }

    private _addDeadEndRocks(
        section: number,
        cellStartX: number,
        cellStartZ: number,
        hitboxFactor: number,
        count: number
    ): number {
        if (!this.hasDeadEnd(section)) return count;
        const { corridorWidth, deadEnd } = this._params;
        const radius = (deadEnd.rockSize / 2) * hitboxFactor;
        const wallOffset = corridorWidth / 2 + deadEnd.rockSize / 2;
        const end = this.getDeadEndEnd(section);
        let rockCount = count;
        for (let progress = this.getDeadEndStart(section); progress <= end; progress += deadEnd.rockSpacing) {
            this.getDeadEndAxisPoint(section, progress, this._axisPoint);
            for (let wallSide = -1; wallSide <= 1; wallSide += 2) {
                this._point.x = this._axisPoint.x;
                this._point.z = this._axisPoint.z;
                this._offsetSideways(this._point, wallSide * wallOffset);
                rockCount = this._addDeadEndWallRock(
                    this._point.x,
                    this._point.z,
                    cellStartX,
                    cellStartZ,
                    radius,
                    rockCount
                );
            }
        }
        this.getDeadEndAxisPoint(section, end + deadEnd.rockSize / 2, this._axisPoint);
        const plugRockCount = Math.ceil((2 * wallOffset) / deadEnd.rockSpacing);
        for (let index = 0; index <= plugRockCount; index++) {
            this._point.x = this._axisPoint.x;
            this._point.z = this._axisPoint.z;
            this._offsetSideways(this._point, -wallOffset + (2 * wallOffset * index) / plugRockCount);
            rockCount = this._addDeadEndWallRock(
                this._point.x,
                this._point.z,
                cellStartX,
                cellStartZ,
                radius,
                rockCount
            );
        }
        return rockCount;
    }

    public generateCellRocks(cellX: number, cellZ: number, hitboxFactor: number): number {
        const { rocksPerCell, rockAttempts, minRockSize, maxRockSize } = this._params;
        const maxDensity = ZoneModel.maxRockDensity;
        const cellSeed = Rng.DeriveSeed(this._seed, LevelModel._ROCK_SEED_INDEX);
        this._rng.reset(Rng.DeriveSeed(cellSeed, cellX * LevelModel._CELL_INDEX_STRIDE + cellZ));
        const cellStartX = cellX * LevelModel._CELL_SIZE;
        const cellStartZ = cellZ * LevelModel._CELL_SIZE;
        let count = 0;
        for (let section = 0; section < LevelModel._SECTION_COUNT; section++) {
            count = this._addDeadEndRocks(section, cellStartX, cellStartZ, hitboxFactor, count);
        }
        const slotCount = Math.round(rocksPerCell * maxDensity);
        const attempts = Math.round(rockAttempts * maxDensity);
        let slots = 0;
        for (let attempt = 0; attempt < attempts && slots < slotCount; attempt++) {
            if (count >= LevelModel._MAX_ROCKS_PER_CELL) break;
            const size = this._rng.range(minRockSize, maxRockSize);
            const reach = size * Math.SQRT1_2;
            const x = cellStartX + this._rng.range(0, LevelModel._CELL_SIZE);
            const z = cellStartZ + this._rng.range(0, LevelModel._CELL_SIZE);
            if (!this._isRockAllowed(x, z, reach, (size / 2) * hitboxFactor)) continue;
            if (this._overlapsCellRock(x, z, reach, count)) continue;
            slots++;
            if (this._rng.next() * maxDensity > ZoneModel.getRockDensityAt(x, z)) continue;
            count = this._pushCellRock(count, x, z, size);
        }
        return count;
    }

    public getPathPoint(progress: number, out: LevelPoint): void {
        const lastSegment = LevelModel._PATH_POINT_COUNT - 2;
        const position = MathUtils.clamp(progress / LevelModel._PATH_POINT_SPACING, 0, lastSegment + 1);
        const index = Math.min(Math.floor(position), lastSegment);
        const fraction = position - index;
        out.x = MathUtils.lerp(
            LevelModel._Read(this._pathXs, index),
            LevelModel._Read(this._pathXs, index + 1),
            fraction
        );
        out.z = MathUtils.lerp(
            LevelModel._Read(this._pathZs, index),
            LevelModel._Read(this._pathZs, index + 1),
            fraction
        );
    }

    public getBranchAxisPoint(section: number, progress: number, out: LevelPoint): void {
        const t = MathUtils.clamp(
            (progress - this.getBranchStart(section)) / LevelModel._Read(this._branchLengths, section),
            0,
            1
        );
        const side = LevelModel._Read(this._branchSides, section);
        this.getPathPoint(progress, out);
        this._offsetSideways(out, side * LevelModel._Read(this._branchAmplitudes, section) * Math.sin(Math.PI * t));
    }

    public getDeadEndAxisPoint(section: number, progress: number, out: LevelPoint): void {
        const side = LevelModel._Read(this._deadEndSides, section);
        const offset = Math.max(0, progress - this.getDeadEndStart(section)) * this._params.deadEnd.spread;
        this.getPathPoint(progress, out);
        this._offsetSideways(out, side * offset);
    }

    public getExitStart(section: number, out: LevelPoint): void {
        out.x = LevelModel._Read(this._exitStartXs, section);
        out.z = LevelModel._Read(this._exitStartZs, section);
    }

    public getExitEnd(section: number, out: LevelPoint): void {
        out.x = LevelModel._Read(this._exitEndXs, section);
        out.z = LevelModel._Read(this._exitEndZs, section);
    }

    public hasBranch(section: number): boolean {
        return LevelModel._Read(this._branchSides, section) !== 0;
    }

    public getBranchStart(section: number): number {
        return LevelModel._Read(this._branchStarts, section);
    }

    public getBranchEnd(section: number): number {
        return this.getBranchStart(section) + LevelModel._Read(this._branchLengths, section);
    }

    public hasDeadEnd(section: number): boolean {
        return LevelModel._Read(this._deadEndSides, section) !== 0;
    }

    public getDeadEndStart(section: number): number {
        return LevelModel._Read(this._deadEndStarts, section);
    }

    public getDeadEndEnd(section: number): number {
        return this.getDeadEndStart(section) + LevelModel._Read(this._deadEndLengths, section);
    }

    public getCellRockX(index: number): number {
        return LevelModel._Read(this._cellRockXs, index);
    }

    public getCellRockZ(index: number): number {
        return LevelModel._Read(this._cellRockZs, index);
    }

    public getCellRockSize(index: number): number {
        return LevelModel._Read(this._cellRockSizes, index);
    }

    public getCellRockRotation(index: number): number {
        return LevelModel._Read(this._cellRockRotations, index);
    }

    public update(): void {
        const lighthouseHeading = Math.atan2(LighthouseModel.x - BoatModel.x, LighthouseModel.z - BoatModel.z);
        BoatModel.clampHeading(lighthouseHeading, this._params.maxHeadingAngle * MathUtils.DEG2RAD);
    }

    public setupDebug(folder: FolderApi): void {
        const levelFolder = folder.addFolder({ title: 'Level Model', expanded: false });
        levelFolder.addBinding(this, 'seed', { readonly: true, format: (value: number) => value.toFixed(0) });
        levelFolder.addBinding(this._params, 'maxHeadingAngle', { min: 0, max: 180, step: 1 });
        const generationFolder = levelFolder.addFolder({ title: 'Generation', expanded: false });
        generationFolder.on('change', (event) => {
            if (event.last) this.onGenerationChange.execute();
        });
        generationFolder.addBinding(this._params, 'corridorWidth', { min: 1, max: 10, step: 0.1 });
        generationFolder.addBinding(this._params, 'pathMaxSlope', { min: 0, max: 15, step: 0.1 });
        generationFolder.addBinding(this._params, 'pathTurn', { min: 0, max: 10, step: 0.1 });
        generationFolder.addBinding(this._params, 'startClearRadius', { min: 0, max: 50, step: 1 });
        generationFolder.addBinding(this._params, 'lighthouseClearRadius', { min: 0, max: 150, step: 1 });
        generationFolder.addBinding(this._params, 'rocksPerCell', { min: 0, max: 60, step: 1 });
        generationFolder.addBinding(this._params, 'rockAttempts', { min: 0, max: 400, step: 1 });
        generationFolder.addBinding(this._params, 'minRockSize', { min: 0.5, max: 10, step: 0.1 });
        generationFolder.addBinding(this._params, 'maxRockSize', { min: 0.5, max: 10, step: 0.1 });
        generationFolder.addBinding(this._params, 'minRockGap', { min: 0, max: 10, step: 0.1 });
        const branchFolder = generationFolder.addFolder({ title: 'Branch', expanded: false });
        branchFolder.addBinding(this._params.branch, 'chance', { min: 0, max: 1, step: 0.01 });
        branchFolder.addBinding(this._params.branch, 'minLength', { min: 10, max: 100, step: 1 });
        branchFolder.addBinding(this._params.branch, 'maxLength', { min: 10, max: 100, step: 1 });
        branchFolder.addBinding(this._params.branch, 'minAmplitude', { min: 0, max: 40, step: 0.5 });
        branchFolder.addBinding(this._params.branch, 'maxAmplitude', { min: 0, max: 40, step: 0.5 });
        const deadEndFolder = generationFolder.addFolder({ title: 'Dead End', expanded: false });
        deadEndFolder.addBinding(this._params.deadEnd, 'chance', { min: 0, max: 1, step: 0.01 });
        deadEndFolder.addBinding(this._params.deadEnd, 'minLength', { min: 10, max: 50, step: 1 });
        deadEndFolder.addBinding(this._params.deadEnd, 'maxLength', { min: 10, max: 50, step: 1 });
        deadEndFolder.addBinding(this._params.deadEnd, 'spread', { min: 0, max: 2, step: 0.05 });
        deadEndFolder.addBinding(this._params.deadEnd, 'rockSize', { min: 1, max: 6, step: 0.1 });
        deadEndFolder.addBinding(this._params.deadEnd, 'rockSpacing', { min: 1, max: 6, step: 0.1 });
        deadEndFolder.addBinding(this._params.deadEnd, 'exitWidth', { min: 1, max: 6, step: 0.1 });
        deadEndFolder.addBinding(this._params.deadEnd, 'exitSlope', { min: 0, max: 4, step: 0.1 });
        deadEndFolder.addBinding(this._params.deadEnd, 'exitMinLength', { min: 0, max: 50, step: 1 });
    }

    public get seed(): number {
        return this._seed;
    }

    public get radius(): number {
        return LevelModel._RADIUS;
    }

    public get cellSize(): number {
        return LevelModel._CELL_SIZE;
    }

    public get pathPointCount(): number {
        return LevelModel._PATH_POINT_COUNT;
    }

    public get sectionCount(): number {
        return LevelModel._SECTION_COUNT;
    }

    public get startX(): number {
        return LevelModel._Read(this._pathXs, 0);
    }

    public get startZ(): number {
        return LevelModel._Read(this._pathZs, 0);
    }

    public get startHeading(): number {
        return Math.atan2(LighthouseModel.x - this.startX, LighthouseModel.z - this.startZ);
    }
}

export default new LevelModel();

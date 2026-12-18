import BoatModel from '@/models/BoatModel';
import LighthouseModel from '@/models/LighthouseModel';
import ZoneModel from '@/models/ZoneModel';
import Rng from '@/tools/Rng';
import HarmonicUtils, { type Harmonic } from '@/utils/HarmonicUtils';
import { Action } from '@benjos/cookware';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

export interface LevelPoint {
    x: number;
    z: number;
}

interface ReefParams {
    minRocks: number;
    maxRocks: number;
    clusterRadius: number;
    ridgeChance: number;
    ridgeSpacing: number;
    ridgeJitter: number;
}

interface RockShapeParams {
    minSize: number;
    maxSize: number;
    sizeExponent: number;
    minHeightRatio: number;
    maxHeightRatio: number;
    needleChance: number;
    needleFactor: number;
    minHeight: number;
    maxHeight: number;
    maxTilt: number;
}

interface LevelParams {
    maxHeadingAngle: number;
    corridorWidth: number;
    corridorWobble: number;
    corridorWobbleLength: number;
    pathMaxSlope: number;
    pathTurn: number;
    startClearRadius: number;
    lighthouseClearRadius: number;
    watchClearMargin: number;
    rocksPerCell: number;
    rockGap: number;
    reef: ReefParams;
    shape: RockShapeParams;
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
    private static readonly _NEIGHBOR_CELL_RADIUS: number = 1;
    private static readonly _PATH_SEED_OFFSET: number = 0;
    private static readonly _START_SEED_INDEX: number = 500;
    private static readonly _LAYOUT_SEED_INDEX: number = 600;
    private static readonly _ROCK_SEED_INDEX: number = 1000;
    private static readonly _CORRIDOR_HARMONICS: readonly Harmonic[] = [
        { rate: 1, phase: 0, weight: 0.6 },
        { rate: 2.7, phase: 0, weight: 0.4 },
    ];
    private static readonly _DEFAULT_PARAMS: LevelParams = {
        maxHeadingAngle: 80,
        corridorWidth: 3,
        corridorWobble: 6,
        corridorWobbleLength: 60,
        pathMaxSlope: 6,
        pathTurn: 2.5,
        startClearRadius: 15,
        lighthouseClearRadius: 50,
        watchClearMargin: 20,
        rocksPerCell: 28,
        rockGap: 0.2,
        reef: {
            minRocks: 3,
            maxRocks: 9,
            clusterRadius: 7,
            ridgeChance: 0.4,
            ridgeSpacing: 2.4,
            ridgeJitter: 25,
        },
        shape: {
            minSize: 0.8,
            maxSize: 5.5,
            sizeExponent: 2.2,
            minHeightRatio: 0.2,
            maxHeightRatio: 1.1,
            needleChance: 0.08,
            needleFactor: 2.4,
            minHeight: 1.2,
            maxHeight: 7,
            maxTilt: 12,
        },
    };

    private readonly _params: LevelParams = structuredClone(LevelModel._DEFAULT_PARAMS);
    private readonly _rng = new Rng(0);
    private readonly _reefRng = new Rng(0);
    private readonly _pathXs = new Float64Array(LevelModel._PATH_POINT_COUNT);
    private readonly _pathZs = new Float64Array(LevelModel._PATH_POINT_COUNT);
    private readonly _cellRockXs = new Float64Array(LevelModel._MAX_ROCKS_PER_CELL);
    private readonly _cellRockZs = new Float64Array(LevelModel._MAX_ROCKS_PER_CELL);
    private readonly _cellRockSizes = new Float64Array(LevelModel._MAX_ROCKS_PER_CELL);
    private readonly _cellRockHeights = new Float64Array(LevelModel._MAX_ROCKS_PER_CELL);
    private readonly _cellRockRotations = new Float64Array(LevelModel._MAX_ROCKS_PER_CELL);
    private readonly _cellRockTiltXs = new Float64Array(LevelModel._MAX_ROCKS_PER_CELL);
    private readonly _cellRockTiltZs = new Float64Array(LevelModel._MAX_ROCKS_PER_CELL);
    private readonly _segmentStart: LevelPoint = { x: 0, z: 0 };
    private readonly _segmentEnd: LevelPoint = { x: 0, z: 0 };
    private _seed = 0;
    private _startAngle = 0;
    private _ridgeAngle = 0;
    private _corridorPhase = 0;
    public readonly onGenerate = new Action();
    public readonly onGenerationChange = new Action();

    private static _Read(values: Float64Array, index: number): number {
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
        this._generateLayout();
        this._generatePath();
        this.onGenerate.execute();
    }

    private _generateStart(): void {
        this._rng.reset(Rng.DeriveSeed(this._seed, LevelModel._START_SEED_INDEX));
        this._startAngle = this._rng.range(0, Math.PI * 2);
    }

    private _generateLayout(): void {
        this._rng.reset(Rng.DeriveSeed(this._seed, LevelModel._LAYOUT_SEED_INDEX));
        this._ridgeAngle = this._rng.range(0, Math.PI);
        this._corridorPhase = this._rng.range(0, Math.PI * 2);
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

    private _getCorridorHalfWidth(x: number, z: number): number {
        const { corridorWidth, corridorWobble, corridorWobbleLength } = this._params;
        const wave = HarmonicUtils.Sum(
            this._getProgress(x, z) / corridorWobbleLength + this._corridorPhase,
            LevelModel._CORRIDOR_HARMONICS
        );
        return (corridorWidth + corridorWobble * (0.5 + 0.5 * wave)) / 2;
    }

    private _isInCell(x: number, z: number, cellStartX: number, cellStartZ: number): boolean {
        return (
            x >= cellStartX &&
            x < cellStartX + LevelModel._CELL_SIZE &&
            z >= cellStartZ &&
            z < cellStartZ + LevelModel._CELL_SIZE
        );
    }

    private _isRockAllowed(x: number, z: number, reach: number): boolean {
        const { lighthouseClearRadius, watchClearMargin, startClearRadius } = this._params;
        const clearRadius = Math.max(lighthouseClearRadius, ZoneModel.krakenWatchRadius + watchClearMargin);
        const distanceToLighthouse = Math.hypot(x - LighthouseModel.x, z - LighthouseModel.z);
        if (distanceToLighthouse > LevelModel._RADIUS || distanceToLighthouse < clearRadius + reach) return false;
        if (Math.hypot(x - this.startX, z - this.startZ) < startClearRadius + reach) return false;
        return this._getDistanceToPath(x, z) >= this._getCorridorHalfWidth(x, z) + reach;
    }

    private _overlapsCellRock(x: number, z: number, radius: number, count: number): boolean {
        for (let index = 0; index < count; index++) {
            const gap = radius + LevelModel._Read(this._cellRockSizes, index) / 2 + this._params.rockGap;
            const deltaX = x - LevelModel._Read(this._cellRockXs, index);
            const deltaZ = z - LevelModel._Read(this._cellRockZs, index);
            if (deltaX * deltaX + deltaZ * deltaZ < gap * gap) return true;
        }
        return false;
    }

    private _getMeanReefRocks(): number {
        const { minRocks, maxRocks } = this._params.reef;
        return (minRocks + maxRocks) / 2;
    }

    private _drawRockSize(sizeScale: number): number {
        const { minSize, maxSize, sizeExponent } = this._params.shape;
        return MathUtils.lerp(minSize, maxSize, Math.pow(this._reefRng.next(), sizeExponent)) * sizeScale;
    }

    private _pushReefRock(count: number, x: number, z: number, size: number): number {
        const { minHeightRatio, maxHeightRatio, needleChance, needleFactor, minHeight, maxHeight, maxTilt } =
            this._params.shape;
        const isNeedle = this._reefRng.next() < needleChance;
        const heightRatio = this._reefRng.range(minHeightRatio, maxHeightRatio) * (isNeedle ? needleFactor : 1);
        const tilt = maxTilt * MathUtils.DEG2RAD;
        this._cellRockXs[count] = x;
        this._cellRockZs[count] = z;
        this._cellRockSizes[count] = size;
        this._cellRockHeights[count] = MathUtils.clamp(size * heightRatio, minHeight, maxHeight);
        this._cellRockRotations[count] = this._reefRng.range(0, Math.PI / 2);
        this._cellRockTiltXs[count] = this._reefRng.range(-tilt, tilt);
        this._cellRockTiltZs[count] = this._reefRng.range(-tilt, tilt);
        return count + 1;
    }

    private _addReef(
        sourceStartX: number,
        sourceStartZ: number,
        cellStartX: number,
        cellStartZ: number,
        count: number
    ): number {
        const { reef } = this._params;
        const maxDensity = ZoneModel.maxRockDensity;
        const acceptance = this._reefRng.next() * maxDensity;
        const centerX = sourceStartX + this._reefRng.range(0, LevelModel._CELL_SIZE);
        const centerZ = sourceStartZ + this._reefRng.range(0, LevelModel._CELL_SIZE);
        if (acceptance > ZoneModel.getRockDensityAt(centerX, centerZ)) return count;
        const isRidge = this._reefRng.next() < reef.ridgeChance;
        const rockCount = Math.floor(this._reefRng.range(reef.minRocks, reef.maxRocks + 1));
        const angle = this._ridgeAngle + this._reefRng.range(-reef.ridgeJitter, reef.ridgeJitter) * MathUtils.DEG2RAD;
        let rockTotal = count;
        for (let index = 0; index < rockCount; index++) {
            if (rockTotal >= LevelModel._MAX_ROCKS_PER_CELL) return rockTotal;
            const t = rockCount > 1 ? index / (rockCount - 1) : 0.5;
            let offsetAlong: number;
            let offsetSide: number;
            let sizeScale: number;
            if (isRidge) {
                offsetAlong = (index - (rockCount - 1) / 2) * reef.ridgeSpacing;
                offsetSide = this._reefRng.range(-0.5, 0.5) * reef.ridgeSpacing;
                sizeScale = 0.7 + 0.5 * (1 - Math.abs(2 * t - 1));
            } else {
                const distance = index === 0 ? 0 : reef.clusterRadius * Math.sqrt(this._reefRng.next());
                const direction = this._reefRng.range(0, Math.PI * 2);
                offsetAlong = Math.cos(direction) * distance;
                offsetSide = Math.sin(direction) * distance;
                sizeScale = index === 0 ? 1.4 : 1 - 0.4 * (distance / reef.clusterRadius);
            }
            const size = this._drawRockSize(sizeScale);
            const x = centerX + Math.cos(angle) * offsetAlong - Math.sin(angle) * offsetSide;
            const z = centerZ + Math.sin(angle) * offsetAlong + Math.cos(angle) * offsetSide;
            if (!this._isInCell(x, z, cellStartX, cellStartZ)) continue;
            if (!this._isRockAllowed(x, z, size * Math.SQRT1_2)) continue;
            if (this._overlapsCellRock(x, z, size / 2, rockTotal)) continue;
            rockTotal = this._pushReefRock(rockTotal, x, z, size);
        }
        return rockTotal;
    }

    private _addSourceCellReefs(
        sourceX: number,
        sourceZ: number,
        cellStartX: number,
        cellStartZ: number,
        count: number
    ): number {
        const reefCount = Math.round((this._params.rocksPerCell * ZoneModel.maxRockDensity) / this._getMeanReefRocks());
        const cellSeed = Rng.DeriveSeed(
            Rng.DeriveSeed(this._seed, LevelModel._ROCK_SEED_INDEX),
            sourceX * LevelModel._CELL_INDEX_STRIDE + sourceZ
        );
        const sourceStartX = sourceX * LevelModel._CELL_SIZE;
        const sourceStartZ = sourceZ * LevelModel._CELL_SIZE;
        let rockTotal = count;
        for (let reefIndex = 0; reefIndex < reefCount; reefIndex++) {
            this._reefRng.reset(Rng.DeriveSeed(cellSeed, reefIndex));
            rockTotal = this._addReef(sourceStartX, sourceStartZ, cellStartX, cellStartZ, rockTotal);
        }
        return rockTotal;
    }

    public generateCellRocks(cellX: number, cellZ: number): number {
        const radius = LevelModel._NEIGHBOR_CELL_RADIUS;
        const cellStartX = cellX * LevelModel._CELL_SIZE;
        const cellStartZ = cellZ * LevelModel._CELL_SIZE;
        let count = 0;
        for (let sourceX = cellX - radius; sourceX <= cellX + radius; sourceX++) {
            for (let sourceZ = cellZ - radius; sourceZ <= cellZ + radius; sourceZ++) {
                count = this._addSourceCellReefs(sourceX, sourceZ, cellStartX, cellStartZ, count);
            }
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

    public getCellRockX(index: number): number {
        return LevelModel._Read(this._cellRockXs, index);
    }

    public getCellRockZ(index: number): number {
        return LevelModel._Read(this._cellRockZs, index);
    }

    public getCellRockSize(index: number): number {
        return LevelModel._Read(this._cellRockSizes, index);
    }

    public getCellRockHeight(index: number): number {
        return LevelModel._Read(this._cellRockHeights, index);
    }

    public getCellRockRotation(index: number): number {
        return LevelModel._Read(this._cellRockRotations, index);
    }

    public getCellRockTiltX(index: number): number {
        return LevelModel._Read(this._cellRockTiltXs, index);
    }

    public getCellRockTiltZ(index: number): number {
        return LevelModel._Read(this._cellRockTiltZs, index);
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
        generationFolder.addBinding(this._params, 'corridorWobble', { min: 0, max: 20, step: 0.5 });
        generationFolder.addBinding(this._params, 'corridorWobbleLength', { min: 5, max: 200, step: 1 });
        generationFolder.addBinding(this._params, 'pathMaxSlope', { min: 0, max: 15, step: 0.1 });
        generationFolder.addBinding(this._params, 'pathTurn', { min: 0, max: 10, step: 0.1 });
        generationFolder.addBinding(this._params, 'startClearRadius', { min: 0, max: 50, step: 1 });
        generationFolder.addBinding(this._params, 'lighthouseClearRadius', { min: 0, max: 150, step: 1 });
        generationFolder.addBinding(this._params, 'watchClearMargin', { min: 0, max: 100, step: 1 });
        generationFolder.addBinding(this._params, 'rocksPerCell', { min: 0, max: 60, step: 1 });
        generationFolder.addBinding(this._params, 'rockGap', { min: -2, max: 5, step: 0.1 });
        const reefFolder = generationFolder.addFolder({ title: 'Reef', expanded: false });
        const { reef, shape } = this._params;
        reefFolder.addBinding(reef, 'minRocks', { min: 1, max: 20, step: 1 });
        reefFolder.addBinding(reef, 'maxRocks', { min: 1, max: 20, step: 1 });
        reefFolder.addBinding(reef, 'clusterRadius', { min: 1, max: 20, step: 0.5 });
        reefFolder.addBinding(reef, 'ridgeChance', { min: 0, max: 1, step: 0.05 });
        reefFolder.addBinding(reef, 'ridgeSpacing', { min: 0.5, max: 6, step: 0.1 });
        reefFolder.addBinding(reef, 'ridgeJitter', { min: 0, max: 90, step: 1 });
        const shapeFolder = generationFolder.addFolder({ title: 'Rock shape', expanded: false });
        shapeFolder.addBinding(shape, 'minSize', { min: 0.2, max: 5, step: 0.1 });
        shapeFolder.addBinding(shape, 'maxSize', { min: 0.5, max: 12, step: 0.1 });
        shapeFolder.addBinding(shape, 'sizeExponent', { min: 0.5, max: 5, step: 0.1 });
        shapeFolder.addBinding(shape, 'minHeightRatio', { min: 0.05, max: 2, step: 0.05 });
        shapeFolder.addBinding(shape, 'maxHeightRatio', { min: 0.05, max: 3, step: 0.05 });
        shapeFolder.addBinding(shape, 'needleChance', { min: 0, max: 1, step: 0.01 });
        shapeFolder.addBinding(shape, 'needleFactor', { min: 1, max: 5, step: 0.1 });
        shapeFolder.addBinding(shape, 'minHeight', { min: 0, max: 2, step: 0.05 });
        shapeFolder.addBinding(shape, 'maxHeight', { min: 1, max: 30, step: 0.5 });
        shapeFolder.addBinding(shape, 'maxTilt', { min: 0, max: 45, step: 1 });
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

    public get startX(): number {
        return LevelModel._Read(this._pathXs, 0);
    }

    public get startZ(): number {
        return LevelModel._Read(this._pathZs, 0);
    }

    public get lighthouseClearRadius(): number {
        return this._params.lighthouseClearRadius;
    }

    public get startHeading(): number {
        return Math.atan2(LighthouseModel.x - this.startX, LighthouseModel.z - this.startZ);
    }
}

export default new LevelModel();

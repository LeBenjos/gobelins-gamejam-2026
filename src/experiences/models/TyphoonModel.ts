import { ZoneId } from '@/constants/ZoneId';
import BoatModel from '@/models/BoatModel';
import HullModel from '@/models/HullModel';
import LevelModel, { type LevelPoint } from '@/models/LevelModel';
import LighthouseModel from '@/models/LighthouseModel';
import ZoneModel from '@/models/ZoneModel';
import Rng from '@/tools/Rng';
import { Action } from '@benjos/cookware';
import type { FolderApi } from 'tweakpane';

interface TyphoonParams {
    whirlpoolSpacing: number;
    whirlpoolMinSide: number;
    whirlpoolMaxSide: number;
    whirlpoolRadius: number;
    whirlpoolCoreRadius: number;
    whirlpoolPull: number;
    whirlpoolSwirl: number;
}

class TyphoonModel {
    private static readonly _MAX_WHIRLPOOL_COUNT: number = 128;
    private static readonly _SEED_INDEX: number = 5000;
    private static readonly _ROUTE_START: number = 60;
    private static readonly _DEFAULT_PARAMS: TyphoonParams = {
        whirlpoolSpacing: 80,
        whirlpoolMinSide: 12,
        whirlpoolMaxSide: 22,
        whirlpoolRadius: 30,
        whirlpoolCoreRadius: 5,
        whirlpoolPull: 7,
        whirlpoolSwirl: 3,
    };

    private readonly _params: TyphoonParams = { ...TyphoonModel._DEFAULT_PARAMS };
    private readonly _rng = new Rng(0);
    private readonly _whirlpoolXs = new Float64Array(TyphoonModel._MAX_WHIRLPOOL_COUNT);
    private readonly _whirlpoolZs = new Float64Array(TyphoonModel._MAX_WHIRLPOOL_COUNT);
    private readonly _point: LevelPoint = { x: 0, z: 0 };
    private _whirlpoolCount = 0;
    private _swallowIndex: number | null = null;
    public readonly onGenerate = new Action();
    public readonly onGenerationChange = new Action();
    public readonly onSwallow = new Action<[number]>();

    private static _Read(values: Float64Array, index: number): number {
        const value = values[index];
        if (value === undefined) throw new Error(`[TyphoonModel]: no whirlpool at index ${index}`);
        return value;
    }

    public reset(): void {
        this._swallowIndex = null;
    }

    public generate(seed: number): void {
        const { whirlpoolSpacing, whirlpoolMinSide, whirlpoolMaxSide } = this._params;
        this._rng.reset(Rng.DeriveSeed(seed, TyphoonModel._SEED_INDEX));
        this._whirlpoolCount = 0;
        for (let progress = TyphoonModel._ROUTE_START; progress < LevelModel.radius; progress += whirlpoolSpacing) {
            LevelModel.getPathPoint(progress, this._point);
            const bearing = Math.atan2(this._point.x - LighthouseModel.x, this._point.z - LighthouseModel.z);
            const side = this._rng.sign() * this._rng.range(whirlpoolMinSide, whirlpoolMaxSide);
            const x = this._point.x + Math.cos(bearing) * side;
            const z = this._point.z - Math.sin(bearing) * side;
            if (ZoneModel.getZoneAt(x, z) !== ZoneId.TYPHOON) continue;
            if (this._whirlpoolCount >= TyphoonModel._MAX_WHIRLPOOL_COUNT) break;
            this._whirlpoolXs[this._whirlpoolCount] = x;
            this._whirlpoolZs[this._whirlpoolCount] = z;
            this._whirlpoolCount++;
        }
        this.onGenerate.execute();
    }

    public update(dt: number): void {
        const { whirlpoolRadius, whirlpoolCoreRadius, whirlpoolPull, whirlpoolSwirl } = this._params;
        let velocityX = 0;
        let velocityZ = 0;
        for (let index = 0; index < this._whirlpoolCount; index++) {
            const deltaX = this.getWhirlpoolX(index) - BoatModel.x;
            const deltaZ = this.getWhirlpoolZ(index) - BoatModel.z;
            const distance = Math.hypot(deltaX, deltaZ);
            if (distance >= whirlpoolRadius) continue;
            if (distance <= whirlpoolCoreRadius) {
                this._swallowIndex = index;
                this.onSwallow.execute(index);
                HullModel.wreck();
                return;
            }
            const strength = ((whirlpoolRadius - distance) / (whirlpoolRadius - whirlpoolCoreRadius)) ** 2;
            velocityX += ((deltaX * whirlpoolPull + deltaZ * whirlpoolSwirl) / distance) * strength;
            velocityZ += ((deltaZ * whirlpoolPull - deltaX * whirlpoolSwirl) / distance) * strength;
        }
        if (velocityX !== 0 || velocityZ !== 0) BoatModel.drift(velocityX, velocityZ, 0, dt);
    }

    public swallow(dt: number): void {
        if (this._swallowIndex === null) return;
        const { whirlpoolCoreRadius, whirlpoolPull, whirlpoolSwirl } = this._params;
        const deltaX = this.getWhirlpoolX(this._swallowIndex) - BoatModel.x;
        const deltaZ = this.getWhirlpoolZ(this._swallowIndex) - BoatModel.z;
        const velocityX = (deltaX * whirlpoolPull + deltaZ * whirlpoolSwirl) / whirlpoolCoreRadius;
        const velocityZ = (deltaZ * whirlpoolPull - deltaX * whirlpoolSwirl) / whirlpoolCoreRadius;
        BoatModel.drift(velocityX, velocityZ, 0, dt);
    }

    public setupDebug(folder: FolderApi): void {
        const typhoonFolder = folder.addFolder({ title: 'Typhoon Model', expanded: false });
        typhoonFolder.addBinding(this, 'whirlpoolCount', {
            readonly: true,
            format: (value: number) => value.toFixed(0),
        });
        typhoonFolder.addBinding(this._params, 'whirlpoolRadius', { min: 5, max: 100, step: 1 });
        typhoonFolder.addBinding(this._params, 'whirlpoolCoreRadius', { min: 1, max: 30, step: 0.5 });
        typhoonFolder.addBinding(this._params, 'whirlpoolPull', { min: 0, max: 20, step: 0.1 });
        typhoonFolder.addBinding(this._params, 'whirlpoolSwirl', { min: 0, max: 20, step: 0.1 });
        const generationFolder = typhoonFolder.addFolder({ title: 'Generation', expanded: false });
        generationFolder.on('change', (event) => {
            if (event.last) this.onGenerationChange.execute();
        });
        generationFolder.addBinding(this._params, 'whirlpoolSpacing', { min: 20, max: 400, step: 5 });
        generationFolder.addBinding(this._params, 'whirlpoolMinSide', { min: 0, max: 80, step: 1 });
        generationFolder.addBinding(this._params, 'whirlpoolMaxSide', { min: 0, max: 80, step: 1 });
    }

    public getWhirlpoolX(index: number): number {
        return TyphoonModel._Read(this._whirlpoolXs, index);
    }

    public getWhirlpoolZ(index: number): number {
        return TyphoonModel._Read(this._whirlpoolZs, index);
    }

    public get hasSwallowedBoat(): boolean {
        return this._swallowIndex !== null;
    }

    public get whirlpoolCount(): number {
        return this._whirlpoolCount;
    }

    public get whirlpoolRadius(): number {
        return this._params.whirlpoolRadius;
    }

    public get whirlpoolCoreRadius(): number {
        return this._params.whirlpoolCoreRadius;
    }
}

export default new TyphoonModel();

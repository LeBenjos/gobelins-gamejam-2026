import { ZoneId } from '@/constants/ZoneId';
import BoatModel from '@/models/BoatModel';
import type { LevelPoint } from '@/models/LevelModel';
import LighthouseModel from '@/models/LighthouseModel';
import Rng from '@/tools/Rng';
import { Action } from '@benjos/cookware';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

interface ZonePatchParams {
    routeCount: number;
    routeMinRadius: number;
    routeMaxRadius: number;
    routeSpread: number;
    count: number;
    minRadius: number;
    maxRadius: number;
    gap: number;
    startClearRadius: number;
    attempts: number;
}

type PathSampler = (progress: number, out: LevelPoint) => void;

interface ZoneParams {
    forcedZone: ZoneId | null;
    blendWidth: number;
    krakenRadius: number;
    krakenWatchRadius: number;
    fogRadius: number;
    patches: ZonePatchParams;
    rockDensities: Record<ZoneId, number>;
}

class ZoneModel {
    private static readonly _MAX_PATCH_COUNT: number = 128;
    private static readonly _PATCH_ZONES: readonly ZoneId[] = [ZoneId.TYPHOON, ZoneId.GHOSTS, ZoneId.ROCKS];
    private static readonly _PATCH_SEED_INDEX: number = 4000;
    private static readonly _DEBUG_MAP_OPTION: string = 'MAP';
    private static readonly _DEFAULT_PARAMS: ZoneParams = {
        forcedZone: null,
        blendWidth: 40,
        krakenRadius: 300,
        krakenWatchRadius: 175,
        fogRadius: 600,
        patches: {
            routeCount: 3,
            routeMinRadius: 70,
            routeMaxRadius: 120,
            routeSpread: 0.5,
            count: 36,
            minRadius: 60,
            maxRadius: 220,
            gap: 30,
            startClearRadius: 80,
            attempts: 40,
        },
        rockDensities: {
            [ZoneId.NEUTRAL]: 0.6,
            [ZoneId.FOG]: 1,
            [ZoneId.TYPHOON]: 0.5,
            [ZoneId.GHOSTS]: 0.5,
            [ZoneId.ROCKS]: 3.5,
            [ZoneId.KRAKEN]: 0.5,
        },
    };

    private readonly _params: ZoneParams = structuredClone(ZoneModel._DEFAULT_PARAMS);
    private readonly _rng = new Rng(0);
    private readonly _patchXs = new Float64Array(ZoneModel._MAX_PATCH_COUNT);
    private readonly _patchZs = new Float64Array(ZoneModel._MAX_PATCH_COUNT);
    private readonly _patchRadii = new Float64Array(ZoneModel._MAX_PATCH_COUNT);
    private readonly _patchZones: ZoneId[] = new Array<ZoneId>(ZoneModel._MAX_PATCH_COUNT).fill(ZoneId.NEUTRAL);
    private readonly _routePoint: LevelPoint = { x: 0, z: 0 };
    private readonly _boatWeights: Record<ZoneId, number> = {
        [ZoneId.NEUTRAL]: 1,
        [ZoneId.FOG]: 0,
        [ZoneId.TYPHOON]: 0,
        [ZoneId.GHOSTS]: 0,
        [ZoneId.ROCKS]: 0,
        [ZoneId.KRAKEN]: 0,
    };
    private _radius = 1;
    private _patchCount = 0;
    private _sampledZone: ZoneId = ZoneId.NEUTRAL;
    private _sampledWeight = 0;
    private _currentZone: ZoneId = ZoneId.NEUTRAL;
    private readonly _debugForcedZone = { zone: ZoneModel._DEBUG_MAP_OPTION };
    private _forcedZoneBinding: ReturnType<FolderApi['addBinding']> | null = null;
    public readonly onGenerate = new Action();
    public readonly onZoneChange = new Action<[ZoneId]>();
    public readonly onForcedZoneChange = new Action();
    public readonly onGenerationChange = new Action();

    private static _Read(values: Float64Array, index: number): number {
        const value = values[index];
        if (value === undefined) throw new Error(`[ZoneModel]: no value at index ${index}`);
        return value;
    }

    public generate(seed: number, radius: number, startX: number, startZ: number, samplePath: PathSampler): void {
        const { count, minRadius, maxRadius } = this._params.patches;
        const patchCount = Math.min(count, ZoneModel._MAX_PATCH_COUNT - this._params.patches.routeCount);
        this._radius = radius;
        this._patchCount = 0;
        if (this._params.forcedZone !== null) {
            this.onGenerate.execute();
            return;
        }
        this._rng.reset(Rng.DeriveSeed(seed, ZoneModel._PATCH_SEED_INDEX));
        this._placeRoutePatches(samplePath);
        for (let index = 0; index < patchCount; index++) {
            const patchRadius = MathUtils.lerp(maxRadius, minRadius, index / Math.max(1, patchCount - 1));
            this._placePatch(patchRadius, startX, startZ);
        }
        this.onGenerate.execute();
    }

    private _placeRoutePatches(samplePath: PathSampler): void {
        const { routeCount, routeMinRadius, routeMaxRadius, routeSpread, gap, startClearRadius } = this._params.patches;
        const routeEnd = this._radius - this._params.fogRadius - gap;
        const slot = (routeEnd - startClearRadius) / Math.max(1, routeCount);
        const maxRadius = Math.min(routeMaxRadius, (slot - gap) / 2);
        if (maxRadius < routeMinRadius) return;
        for (let index = 0; index < routeCount; index++) {
            const patchRadius = this._rng.range(routeMinRadius, maxRadius);
            const slack = (slot - gap) / 2 - patchRadius;
            samplePath(startClearRadius + slot * (index + 0.5) + this._rng.range(-slack, slack), this._routePoint);
            const { x, z } = this._routePoint;
            const bearing = Math.atan2(x - LighthouseModel.x, z - LighthouseModel.z);
            const lateral = this._rng.range(-routeSpread, routeSpread) * patchRadius;
            this._pushPatch(x + Math.cos(bearing) * lateral, z - Math.sin(bearing) * lateral, patchRadius);
        }
    }

    private _placePatch(patchRadius: number, startX: number, startZ: number): void {
        const { gap, startClearRadius, attempts } = this._params.patches;
        const inner = this._params.fogRadius + gap + patchRadius;
        const outer = this._radius - patchRadius;
        if (outer <= inner) return;
        for (let attempt = 0; attempt < attempts; attempt++) {
            const angle = this._rng.range(0, Math.PI * 2);
            const distance = Math.sqrt(this._rng.range(inner * inner, outer * outer));
            const x = LighthouseModel.x + Math.sin(angle) * distance;
            const z = LighthouseModel.z + Math.cos(angle) * distance;
            if (Math.hypot(x - startX, z - startZ) < startClearRadius + patchRadius) continue;
            if (this._overlapsPatch(x, z, patchRadius + gap)) continue;
            this._pushPatch(x, z, patchRadius);
            return;
        }
    }

    private _overlapsPatch(x: number, z: number, reach: number): boolean {
        for (let index = 0; index < this._patchCount; index++) {
            const gap = reach + ZoneModel._Read(this._patchRadii, index);
            const deltaX = x - ZoneModel._Read(this._patchXs, index);
            const deltaZ = z - ZoneModel._Read(this._patchZs, index);
            if (deltaX * deltaX + deltaZ * deltaZ < gap * gap) return true;
        }
        return false;
    }

    private _pushPatch(x: number, z: number, patchRadius: number): void {
        const zones = ZoneModel._PATCH_ZONES;
        const zone = zones[Math.floor(this._rng.next() * zones.length)];
        if (!zone) throw new Error('[ZoneModel]: no zone drawn for the patch');
        this._patchXs[this._patchCount] = x;
        this._patchZs[this._patchCount] = z;
        this._patchRadii[this._patchCount] = patchRadius;
        this._patchZones[this._patchCount] = zone;
        this._patchCount++;
    }

    public reset(): void {
        this._updateBoatWeights();
        this._currentZone = this.getZoneAt(BoatModel.x, BoatModel.z);
    }

    private _sample(x: number, z: number): void {
        const { forcedZone, blendWidth, krakenRadius, fogRadius } = this._params;
        if (forcedZone !== null) {
            this._sampledZone = forcedZone;
            this._sampledWeight = forcedZone === ZoneId.NEUTRAL ? 0 : 1;
            return;
        }
        const lighthouseDistance = Math.hypot(x - LighthouseModel.x, z - LighthouseModel.z);
        this._sampledZone = ZoneId.KRAKEN;
        this._sampledWeight = 1 - MathUtils.smoothstep(lighthouseDistance, krakenRadius - blendWidth, krakenRadius);
        if (this._sampledWeight > 0) return;
        if (lighthouseDistance < fogRadius) {
            this._sampledZone = ZoneId.FOG;
            this._sampledWeight =
                MathUtils.smoothstep(lighthouseDistance, krakenRadius, krakenRadius + blendWidth) *
                (1 - MathUtils.smoothstep(lighthouseDistance, fogRadius - blendWidth, fogRadius));
            return;
        }
        for (let index = 0; index < this._patchCount; index++) {
            const patchRadius = ZoneModel._Read(this._patchRadii, index);
            const distance = Math.hypot(
                x - ZoneModel._Read(this._patchXs, index),
                z - ZoneModel._Read(this._patchZs, index)
            );
            if (distance >= patchRadius) continue;
            this._sampledZone = this.getPatchZone(index);
            this._sampledWeight = 1 - MathUtils.smoothstep(distance, patchRadius - blendWidth, patchRadius);
            return;
        }
        this._sampledZone = ZoneId.NEUTRAL;
        this._sampledWeight = 0;
    }

    private _updateBoatWeights(): void {
        for (const zone of Object.values(ZoneId)) this._boatWeights[zone] = 0;
        this._sample(BoatModel.x, BoatModel.z);
        this._boatWeights[this._sampledZone] = this._sampledWeight;
        this._boatWeights[ZoneId.NEUTRAL] = 1 - this._sampledWeight;
    }

    public getZoneAt(x: number, z: number): ZoneId {
        this._sample(x, z);
        return this._sampledWeight >= 0.5 ? this._sampledZone : ZoneId.NEUTRAL;
    }

    public getRockDensityAt(x: number, z: number): number {
        const densities = this._params.rockDensities;
        this._sample(x, z);
        return MathUtils.lerp(densities[ZoneId.NEUTRAL], densities[this._sampledZone], this._sampledWeight);
    }

    public getBoatWeight(zone: ZoneId): number {
        return this._boatWeights[zone];
    }

    public getPatchX(index: number): number {
        return ZoneModel._Read(this._patchXs, index);
    }

    public getPatchZ(index: number): number {
        return ZoneModel._Read(this._patchZs, index);
    }

    public getPatchRadius(index: number): number {
        return ZoneModel._Read(this._patchRadii, index);
    }

    public getPatchZone(index: number): ZoneId {
        const zone = this._patchZones[index];
        if (!zone) throw new Error(`[ZoneModel]: no patch at index ${index}`);
        return zone;
    }

    public setForcedZone(zone: ZoneId | null): void {
        if (zone === this._params.forcedZone) return;
        this._params.forcedZone = zone;
        this._debugForcedZone.zone = zone ?? ZoneModel._DEBUG_MAP_OPTION;
        this._forcedZoneBinding?.refresh();
        this.onForcedZoneChange.execute();
    }

    public update(): void {
        this._updateBoatWeights();
        const zone = this.getZoneAt(BoatModel.x, BoatModel.z);
        if (zone === this._currentZone) return;
        this._currentZone = zone;
        this.onZoneChange.execute(zone);
    }

    public setupDebug(folder: FolderApi): void {
        const zoneFolder = folder.addFolder({ title: 'Zone Model', expanded: false });
        zoneFolder.addBinding(this, 'currentZone', { readonly: true });
        this._debugForcedZone.zone = this._params.forcedZone ?? ZoneModel._DEBUG_MAP_OPTION;
        const forcedZoneOptions: Record<string, string> = { map: ZoneModel._DEBUG_MAP_OPTION };
        for (const zone of Object.values(ZoneId)) forcedZoneOptions[zone] = zone;
        this._forcedZoneBinding = zoneFolder
            .addBinding(this._debugForcedZone, 'zone', { label: 'forcedZone', options: forcedZoneOptions })
            .on('change', (event) => {
                this.setForcedZone(Object.values(ZoneId).find((zone) => zone === event.value) ?? null);
            });
        zoneFolder.addBinding(this._params, 'blendWidth', { min: 0, max: 150, step: 5 });
        const generationFolder = zoneFolder.addFolder({ title: 'Generation', expanded: false });
        generationFolder.on('change', (event) => {
            if (event.last) this.onGenerationChange.execute();
        });
        generationFolder.addBinding(this._params, 'krakenRadius', { min: 50, max: 800, step: 10 });
        generationFolder.addBinding(this._params, 'krakenWatchRadius', { min: 0, max: 800, step: 5 });
        generationFolder.addBinding(this._params, 'fogRadius', { min: 50, max: 1400, step: 10 });
        const patchesFolder = generationFolder.addFolder({ title: 'Patches', expanded: false });
        const { patches } = this._params;
        patchesFolder.addBinding(patches, 'routeCount', { min: 0, max: 8, step: 1 });
        patchesFolder.addBinding(patches, 'routeMinRadius', { min: 10, max: 300, step: 5 });
        patchesFolder.addBinding(patches, 'routeMaxRadius', { min: 10, max: 300, step: 5 });
        patchesFolder.addBinding(patches, 'routeSpread', { min: 0, max: 1.5, step: 0.05 });
        patchesFolder.addBinding(patches, 'count', { min: 0, max: ZoneModel._MAX_PATCH_COUNT, step: 1 });
        patchesFolder.addBinding(patches, 'minRadius', { min: 10, max: 400, step: 5 });
        patchesFolder.addBinding(patches, 'maxRadius', { min: 10, max: 400, step: 5 });
        patchesFolder.addBinding(patches, 'gap', { min: 0, max: 200, step: 5 });
        patchesFolder.addBinding(patches, 'startClearRadius', { min: 0, max: 300, step: 5 });
        const rocksFolder = generationFolder.addFolder({ title: 'Rock density', expanded: false });
        for (const zone of Object.values(ZoneId)) {
            rocksFolder.addBinding(this._params.rockDensities, zone, { min: 0, max: 5, step: 0.05 });
        }
    }

    public get currentZone(): ZoneId {
        return this._currentZone;
    }

    public get forcedZone(): ZoneId | null {
        return this._params.forcedZone;
    }

    public get patchCount(): number {
        return this._patchCount;
    }

    public get krakenRadius(): number {
        return this._params.krakenRadius;
    }

    public get krakenWatchRadius(): number {
        return this._params.krakenWatchRadius;
    }

    public get fogRadius(): number {
        return this._params.fogRadius;
    }

    public get maxRockDensity(): number {
        return Math.max(...Object.values(this._params.rockDensities));
    }
}

export default new ZoneModel();

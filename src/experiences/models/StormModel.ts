import BoatModel from '@/models/BoatModel';
import LevelModel from '@/models/LevelModel';
import LighthouseModel from '@/models/LighthouseModel';
import HarmonicUtils, { type Harmonic } from '@/utils/HarmonicUtils';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

interface StormParams {
    calmIntensity: number;
    rampExponent: number;
    shelterBlend: number;
    maxSwell: number;
    windDrift: number;
    gustStrength: number;
    windWander: number;
    waveYaw: number;
}

class StormModel {
    private static readonly _MIN_START_DISTANCE: number = 1;
    private static readonly _QUARTER_TURN: number = Math.PI / 2;
    private static readonly _GUST_HARMONICS: readonly Harmonic[] = [
        { rate: 0.7, phase: 0, weight: 0.6 },
        { rate: 1.9, phase: 1.1, weight: 0.4 },
    ];
    private static readonly _WANDER_HARMONICS: readonly Harmonic[] = [
        { rate: 0.13, phase: 0.5, weight: 0.7 },
        { rate: 0.31, phase: 2.4, weight: 0.3 },
    ];
    private static readonly _YAW_HARMONICS: readonly Harmonic[] = [
        { rate: 0.9, phase: 0.3, weight: 0.5 },
        { rate: 2.1, phase: 2.2, weight: 0.3 },
        { rate: 0.37, phase: 1.4, weight: 0.2 },
    ];
    private static readonly _DEFAULT_PARAMS: StormParams = {
        calmIntensity: 0.1,
        rampExponent: 1.5,
        shelterBlend: 40,
        maxSwell: 3,
        windDrift: 2,
        gustStrength: 0.6,
        windWander: 30,
        waveYaw: 25,
    };

    private readonly _params: StormParams = { ...StormModel._DEFAULT_PARAMS };
    private _startDistance = StormModel._MIN_START_DISTANCE;
    private _intensity = 0;
    private _time = 0;
    private _windSide = 1;
    private _windAngle = 0;
    private _windSpeed = 0;
    private _yawSpeed = 0;

    public reset(): void {
        this._startDistance = Math.max(StormModel._MIN_START_DISTANCE, this._getLighthouseDistance());
        this._windSide = LevelModel.seed % 2 === 0 ? 1 : -1;
        this._time = 0;
        this._updateIntensity();
        this._updateWind();
    }

    private _getLighthouseDistance(): number {
        return Math.hypot(LighthouseModel.x - BoatModel.x, LighthouseModel.z - BoatModel.z);
    }

    private _updateIntensity(): void {
        const { calmIntensity, rampExponent, shelterBlend } = this._params;
        const distance = this._getLighthouseDistance();
        const progress = MathUtils.clamp(1 - distance / this._startDistance, 0, 1);
        const shelterRadius = LevelModel.lighthouseClearRadius;
        const shelter = 1 - MathUtils.smoothstep(distance, shelterRadius, shelterRadius + shelterBlend);
        const rising = MathUtils.lerp(calmIntensity, 1, Math.pow(progress, rampExponent));
        this._intensity = MathUtils.lerp(rising, calmIntensity, shelter);
    }

    private _updateWind(): void {
        const { windDrift, gustStrength, windWander, waveYaw } = this._params;
        const lighthouseBearing = Math.atan2(LighthouseModel.x - BoatModel.x, LighthouseModel.z - BoatModel.z);
        const wander = windWander * MathUtils.DEG2RAD * HarmonicUtils.Sum(this._time, StormModel._WANDER_HARMONICS);
        this._windAngle = lighthouseBearing + this._windSide * StormModel._QUARTER_TURN + wander;
        const gust = 1 + gustStrength * HarmonicUtils.Sum(this._time, StormModel._GUST_HARMONICS);
        this._windSpeed = windDrift * this._intensity * gust;
        const yawWave = HarmonicUtils.Sum(this._time, StormModel._YAW_HARMONICS);
        this._yawSpeed = waveYaw * MathUtils.DEG2RAD * this._intensity * yawWave;
    }

    public update(dt: number): void {
        this._time += dt;
        this._updateIntensity();
        this._updateWind();
        BoatModel.drift(
            Math.sin(this._windAngle) * this._windSpeed,
            Math.cos(this._windAngle) * this._windSpeed,
            this._yawSpeed,
            dt
        );
    }

    public setupDebug(folder: FolderApi): void {
        const stormFolder = folder.addFolder({ title: 'Storm Model', expanded: false });
        stormFolder.addBinding(this, 'intensity', { readonly: true });
        stormFolder.addBinding(this._params, 'calmIntensity', { min: 0, max: 1, step: 0.01 });
        stormFolder.addBinding(this._params, 'rampExponent', { min: 0.2, max: 5, step: 0.1 });
        stormFolder.addBinding(this._params, 'shelterBlend', { min: 0, max: 200, step: 1 });
        stormFolder.addBinding(this._params, 'maxSwell', { min: 1, max: 6, step: 0.1 });
        stormFolder.addBinding(this._params, 'windDrift', { min: 0, max: 8, step: 0.1 });
        stormFolder.addBinding(this._params, 'gustStrength', { min: 0, max: 1, step: 0.05 });
        stormFolder.addBinding(this._params, 'windWander', { min: 0, max: 90, step: 1 });
        stormFolder.addBinding(this._params, 'waveYaw', { min: 0, max: 90, step: 1 });
    }

    public get intensity(): number {
        return this._intensity;
    }

    public get swell(): number {
        return MathUtils.lerp(1, this._params.maxSwell, this._intensity);
    }
}

export default new StormModel();

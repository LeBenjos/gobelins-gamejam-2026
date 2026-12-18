import BoatModel from '@/models/BoatModel';
import LevelModel from '@/models/LevelModel';
import { ZoneId } from '@/constants/ZoneId';
import LighthouseModel from '@/models/LighthouseModel';
import ViewpointModel from '@/models/ViewpointModel';
import ZoneModel from '@/models/ZoneModel';
import HarmonicUtils, { type Harmonic } from '@/utils/HarmonicUtils';
import { Action } from '@benjos/cookware';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

interface StormParams {
    timeLimit: number;
    warningTime: number;
    calmIntensity: number;
    rampExponent: number;
    shelterBlend: number;
    maxSwell: number;
    windDrift: number;
    gustStrength: number;
    windWander: number;
    waveYaw: number;
    lightningRate: number;
    stormLightningRate: number;
    typhoonLightningRate: number;
    rainStart: number;
    lighthouseViewRain: number;
    lighthouseViewLightningRate: number;
}

class StormModel {
    private static readonly _MIN_START_DISTANCE: number = 1;
    private static readonly _QUARTER_TURN: number = Math.PI / 2;
    private static readonly _FIRST_STRIKE_END: number = 0.06;
    private static readonly _GAP_END: number = 0.12;
    private static readonly _GAP_LEVEL: number = 0.15;
    private static readonly _SECOND_STRIKE_END: number = 0.2;
    private static readonly _SECOND_STRIKE_LEVEL: number = 0.8;
    private static readonly _AFTERGLOW_DECAY: number = 10;
    private static readonly _FLASH_DURATION: number = 0.6;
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
        timeLimit: 420,
        warningTime: 10,
        calmIntensity: 0.1,
        rampExponent: 1.5,
        shelterBlend: 40,
        maxSwell: 3,
        windDrift: 2,
        gustStrength: 0.6,
        windWander: 30,
        waveYaw: 25,
        lightningRate: 0.08,
        stormLightningRate: 0.2,
        typhoonLightningRate: 0.3,
        rainStart: 0.05,
        lighthouseViewRain: 0.5,
        lighthouseViewLightningRate: 0.15,
    };

    public readonly onStrike = new Action();

    private readonly _params: StormParams = { ...StormModel._DEFAULT_PARAMS };
    private _startDistance = StormModel._MIN_START_DISTANCE;
    private _intensity = 0;
    private _time = 0;
    private _windSide = 1;
    private _windAngle = 0;
    private _windSpeed = 0;
    private _yawSpeed = 0;
    private _flashTime = -1;
    private _sailingTime = 0;
    public readonly onTimeOut = new Action();

    public reset(): void {
        this._startDistance = Math.max(StormModel._MIN_START_DISTANCE, this._getLighthouseDistance());
        this._windSide = LevelModel.seed % 2 === 0 ? 1 : -1;
        this._time = 0;
        this._flashTime = -1;
        this._sailingTime = 0;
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

    private _updateLightning(dt: number): void {
        if (this._flashTime >= 0) return;
        if (Math.random() < this._getLightningRate() * dt) this._strike();
    }

    private _strike(): void {
        this._flashTime = 0;
        this.onStrike.execute();
    }

    private _getLightningRate(): number {
        const { lightningRate, stormLightningRate, typhoonLightningRate, lighthouseViewLightningRate } = this._params;
        if (ViewpointModel.isOnLighthouse) return lighthouseViewLightningRate;
        const stormRate = MathUtils.lerp(lightningRate, stormLightningRate, this._intensity);
        return MathUtils.lerp(stormRate, typhoonLightningRate, ZoneModel.getBoatWeight(ZoneId.TYPHOON));
    }

    public update(dt: number): void {
        const wasTimeLeft = this.remainingTime > 0;
        this._sailingTime += dt;
        this.updateWeather(dt);
        BoatModel.drift(this.windX, this.windZ, this._yawSpeed, dt);
        if (wasTimeLeft && this.remainingTime <= 0) this.onTimeOut.execute();
    }

    public updateWeather(dt: number): void {
        this._time += dt;
        this._updateIntensity();
        this._updateWind();
        this._updateLightning(dt);
    }

    public updateFlash(dt: number): void {
        if (this._flashTime < 0) return;
        this._flashTime += dt;
        if (this._flashTime > StormModel._FLASH_DURATION) this._flashTime = -1;
    }

    public setupDebug(folder: FolderApi): void {
        const stormFolder = folder.addFolder({ title: 'Storm Model', expanded: false });
        stormFolder.addBinding(this, 'remainingTime', { readonly: true });
        stormFolder.addBinding(this._params, 'timeLimit', { min: 10, max: 600, step: 1 });
        stormFolder.addBinding(this._params, 'warningTime', { min: 0, max: 60, step: 1 });
        stormFolder.addBinding(this, 'intensity', { readonly: true });
        stormFolder.addBinding(this._params, 'calmIntensity', { min: 0, max: 1, step: 0.01 });
        stormFolder.addBinding(this._params, 'rampExponent', { min: 0.2, max: 5, step: 0.1 });
        stormFolder.addBinding(this._params, 'shelterBlend', { min: 0, max: 200, step: 1 });
        stormFolder.addBinding(this._params, 'maxSwell', { min: 1, max: 6, step: 0.1 });
        stormFolder.addBinding(this._params, 'windDrift', { min: 0, max: 8, step: 0.1 });
        stormFolder.addBinding(this._params, 'gustStrength', { min: 0, max: 1, step: 0.05 });
        stormFolder.addBinding(this._params, 'windWander', { min: 0, max: 90, step: 1 });
        stormFolder.addBinding(this._params, 'waveYaw', { min: 0, max: 90, step: 1 });
        stormFolder.addBinding(this._params, 'lightningRate', { min: 0, max: 1, step: 0.01 });
        stormFolder.addBinding(this._params, 'stormLightningRate', { min: 0, max: 2, step: 0.01 });
        stormFolder.addBinding(this._params, 'typhoonLightningRate', { min: 0, max: 2, step: 0.01 });
        stormFolder.addBinding(this._params, 'rainStart', { min: 0, max: 0.95, step: 0.01 });
        stormFolder.addBinding(this._params, 'lighthouseViewRain', { min: 0, max: 1, step: 0.01 });
        stormFolder.addBinding(this._params, 'lighthouseViewLightningRate', { min: 0, max: 2, step: 0.01 });
        stormFolder.addButton({ title: 'strike' }).on('click', () => {
            this._strike();
        });
    }

    public get intensity(): number {
        return this._intensity;
    }

    public get flash(): number {
        const time = this._flashTime;
        if (time < 0) return 0;
        if (time < StormModel._FIRST_STRIKE_END) return 1;
        if (time < StormModel._GAP_END) return StormModel._GAP_LEVEL;
        if (time < StormModel._SECOND_STRIKE_END) return StormModel._SECOND_STRIKE_LEVEL;
        return (
            StormModel._SECOND_STRIKE_LEVEL *
            Math.exp(-(time - StormModel._SECOND_STRIKE_END) * StormModel._AFTERGLOW_DECAY)
        );
    }

    public get remainingTime(): number {
        return Math.max(0, this._params.timeLimit - this._sailingTime);
    }

    public get isRunningOut(): boolean {
        return this.remainingTime <= this._params.warningTime;
    }

    public get swell(): number {
        return MathUtils.lerp(1, this._params.maxSwell, this._intensity);
    }

    public get rain(): number {
        const { rainStart, lighthouseViewRain } = this._params;
        if (ViewpointModel.isOnLighthouse) return lighthouseViewRain;
        return MathUtils.clamp((this._intensity - rainStart) / (1 - rainStart), 0, 1);
    }

    public get windAngle(): number {
        return this._windAngle;
    }

    public get windX(): number {
        return Math.sin(this._windAngle) * this._windSpeed;
    }

    public get windZ(): number {
        return Math.cos(this._windAngle) * this._windSpeed;
    }
}

export default new StormModel();

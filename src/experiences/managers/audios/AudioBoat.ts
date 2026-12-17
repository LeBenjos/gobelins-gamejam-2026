import { SoundId } from '@/constants/SoundId';
import BoatModel from '@/models/BoatModel';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';
import AudioLoop, { type AudioGetBuffer } from './AudioLoop';
import AudioVariants from './AudioVariants';

export type AudioPlayVolume = (id: SoundId, volume: number) => void;

interface EngineLoopData {
    soundId: SoundId;
    gain: number;
    baseRate: number;
    speedRate: number;
    accelerationRate: number;
}

interface AudioBoatParams {
    engineVolume: number;
    engineLevelResponse: number;
    speedReference: number;
    idleStart: number;
    idleEnd: number;
    fastStart: number;
    fastEnd: number;
    accelerationThreshold: number;
    accelerationResponse: number;
    accelerationBoost: number;
    decelerationMinSpeed: number;
    decelerationRise: number;
    decelerationFall: number;
    decelerationStart: number;
    decelerationEnd: number;
    creakTurnReference: number;
    creakSpeedReference: number;
    creakTurnBase: number;
    creakAccelerationStress: number;
    creakAccelerationMaxSpeed: number;
    creakBrakeStress: number;
    creakBrakeMinSpeed: number;
    creakBrakeThreshold: number;
    creakThreshold: number;
    creakMinDelay: number;
    creakMaxDelay: number;
    creakBaseGain: number;
    creakStressGain: number;
    creakMaxGain: number;
}

export default class AudioBoat {
    private static readonly _IDLE: EngineLoopData = {
        soundId: SoundId.ENGINE_IDLE,
        gain: 1,
        baseRate: 0.92,
        speedRate: 0.25,
        accelerationRate: 0.05,
    };
    private static readonly _SLOW: EngineLoopData = {
        soundId: SoundId.ENGINE_SLOW,
        gain: 0.9,
        baseRate: 0.88,
        speedRate: 0.3,
        accelerationRate: 0.06,
    };
    private static readonly _FAST: EngineLoopData = {
        soundId: SoundId.ENGINE_FAST,
        gain: 0.66,
        baseRate: 0.9,
        speedRate: 0.18,
        accelerationRate: 0.06,
    };
    private static readonly _DECELERATION: EngineLoopData = {
        soundId: SoundId.ENGINE_DECELERATION,
        gain: 0.85,
        baseRate: 0.78,
        speedRate: 0.3,
        accelerationRate: 0,
    };
    private static readonly _CREAK_IDS: readonly SoundId[] = [
        SoundId.HULL_CREAK_1,
        SoundId.HULL_CREAK_2,
        SoundId.HULL_CREAK_3,
        SoundId.HULL_CREAK_4,
        SoundId.HULL_CREAK_5,
        SoundId.HULL_CREAK_6,
        SoundId.HULL_CREAK_7,
        SoundId.HULL_CREAK_8,
    ];
    private static readonly _DEFAULT_PARAMS: AudioBoatParams = {
        engineVolume: 0.4,
        engineLevelResponse: 3,
        speedReference: 0.92,
        idleStart: 0.03,
        idleEnd: 0.3,
        fastStart: 0.5,
        fastEnd: 0.85,
        accelerationThreshold: 0.05,
        accelerationResponse: 4,
        accelerationBoost: 0.18,
        decelerationMinSpeed: 0.12,
        decelerationRise: 6,
        decelerationFall: 2.5,
        decelerationStart: 0.08,
        decelerationEnd: 0.35,
        creakTurnReference: 0.96,
        creakSpeedReference: 0.67,
        creakTurnBase: 0.25,
        creakAccelerationStress: 0.55,
        creakAccelerationMaxSpeed: 0.85,
        creakBrakeStress: 0.5,
        creakBrakeMinSpeed: 0.25,
        creakBrakeThreshold: 2,
        creakThreshold: 0.5,
        creakMinDelay: 1.3,
        creakMaxDelay: 2.6,
        creakBaseGain: 0.16,
        creakStressGain: 0.25,
        creakMaxGain: 0.45,
    };

    private readonly _params: AudioBoatParams = { ...AudioBoat._DEFAULT_PARAMS };
    private readonly _play: AudioPlayVolume;
    private readonly _idle: AudioLoop;
    private readonly _slow: AudioLoop;
    private readonly _fast: AudioLoop;
    private readonly _deceleration: AudioLoop;
    private readonly _creaks: AudioVariants;
    private _engineLevel = 0;
    private _accelerating = 0;
    private _decelerating = 0;
    private _creakDelay = 0;
    private _stress = 0;

    constructor(context: AudioContext, output: AudioNode, getBuffer: AudioGetBuffer, play: AudioPlayVolume) {
        this._play = play;
        this._idle = new AudioLoop(context, output, AudioBoat._IDLE.soundId, getBuffer);
        this._slow = new AudioLoop(context, output, AudioBoat._SLOW.soundId, getBuffer);
        this._fast = new AudioLoop(context, output, AudioBoat._FAST.soundId, getBuffer);
        this._deceleration = new AudioLoop(context, output, AudioBoat._DECELERATION.soundId, getBuffer);
        this._creaks = new AudioVariants(AudioBoat._CREAK_IDS);
    }

    public update(dt: number, engineLevel: number, isSailing: boolean): void {
        this._engineLevel = MathUtils.damp(this._engineLevel, engineLevel, this._params.engineLevelResponse, dt);
        this._updateEngine(dt);
        this._creakDelay = Math.max(0, this._creakDelay - dt);
        if (isSailing) this._updateCreaks();
    }

    private _updateEngine(dt: number): void {
        const { idleStart, idleEnd, fastStart, fastEnd, decelerationStart, decelerationEnd } = this._params;
        const speed = this._getSpeedRatio();
        this._updateAccelerating(dt);
        this._updateDecelerating(dt, speed);
        const idle = 1 - MathUtils.smoothstep(speed, idleStart, idleEnd);
        const fast = MathUtils.smoothstep(speed, fastStart, fastEnd);
        const slow = Math.max(0, 1 - idle - fast);
        const deceleration = this._decelerating * MathUtils.smoothstep(speed, decelerationStart, decelerationEnd);
        const volume =
            this._params.engineVolume * this._engineLevel * (1 + this._params.accelerationBoost * this._accelerating);
        const kept = volume * (1 - deceleration);
        this._updateEngineLoop(this._idle, AudioBoat._IDLE, idle * kept, speed);
        this._updateEngineLoop(this._slow, AudioBoat._SLOW, slow * kept, speed);
        this._updateEngineLoop(this._fast, AudioBoat._FAST, fast * kept, speed);
        this._updateEngineLoop(this._deceleration, AudioBoat._DECELERATION, deceleration * volume, speed);
    }

    private _updateEngineLoop(loop: AudioLoop, data: Readonly<EngineLoopData>, gain: number, speed: number): void {
        const rate = data.baseRate + data.speedRate * speed + data.accelerationRate * this._accelerating;
        loop.update(gain * data.gain, rate);
    }

    private _getSpeedRatio(): number {
        const reference = BoatModel.maxSpeed * this._params.speedReference;
        return reference > 0 ? MathUtils.clamp(Math.abs(BoatModel.speed) / reference, 0, 1) : 0;
    }

    private _updateAccelerating(dt: number): void {
        const target = BoatModel.acceleration > this._params.accelerationThreshold ? 1 : 0;
        this._accelerating = MathUtils.damp(this._accelerating, target, this._params.accelerationResponse, dt);
    }

    private _updateDecelerating(dt: number, speed: number): void {
        const { decelerationMinSpeed, accelerationThreshold, decelerationRise, decelerationFall } = this._params;
        const isSlowingDown = speed > decelerationMinSpeed && BoatModel.acceleration < -accelerationThreshold;
        const step = (isSlowingDown ? decelerationRise : decelerationFall) * dt;
        this._decelerating = MathUtils.clamp(this._decelerating + (isSlowingDown ? step : -step), 0, 1);
    }

    private _updateCreaks(): void {
        this._stress = this._getStress();
        if (this._stress <= this._params.creakThreshold || this._creakDelay > 0) return;
        const { creakMinDelay, creakMaxDelay, creakBaseGain, creakStressGain, creakMaxGain } = this._params;
        this._play(this._creaks.next(), Math.min(creakMaxGain, creakBaseGain + creakStressGain * this._stress));
        this._creakDelay = MathUtils.lerp(creakMinDelay, creakMaxDelay, Math.random());
    }

    private _getStress(): number {
        const params = this._params;
        const maxSpeed = BoatModel.maxSpeed;
        if (maxSpeed <= 0) return 0;
        const speed = Math.abs(BoatModel.speed);
        const speedFactor = Math.min(1, speed / (maxSpeed * params.creakSpeedReference));
        const turn = Math.min(1, Math.abs(BoatModel.angularVelocity) / params.creakTurnReference);
        let stress = turn * (params.creakTurnBase + (1 - params.creakTurnBase) * speedFactor);
        const acceleration = BoatModel.acceleration;
        if (acceleration > params.accelerationThreshold && speed < maxSpeed * params.creakAccelerationMaxSpeed) {
            stress += params.creakAccelerationStress;
        }
        if (acceleration < -params.creakBrakeThreshold && speed > maxSpeed * params.creakBrakeMinSpeed) {
            stress += params.creakBrakeStress;
        }
        return stress;
    }

    public setupDebug(folder: FolderApi): void {
        const boatFolder = folder.addFolder({ title: 'Boat', expanded: false });
        boatFolder.addBinding(this, 'stress', { readonly: true });
        boatFolder.addBinding(this._params, 'engineVolume', { min: 0, max: 2, step: 0.01 });
        boatFolder.addBinding(this._params, 'speedReference', { min: 0.1, max: 2, step: 0.01 });
        boatFolder.addBinding(this._params, 'idleStart', { min: 0, max: 1, step: 0.01 });
        boatFolder.addBinding(this._params, 'idleEnd', { min: 0, max: 1, step: 0.01 });
        boatFolder.addBinding(this._params, 'fastStart', { min: 0, max: 1, step: 0.01 });
        boatFolder.addBinding(this._params, 'fastEnd', { min: 0, max: 1, step: 0.01 });
        boatFolder.addBinding(this._params, 'accelerationBoost', { min: 0, max: 1, step: 0.01 });
        boatFolder.addBinding(this._params, 'decelerationRise', { min: 0, max: 20, step: 0.1 });
        boatFolder.addBinding(this._params, 'decelerationFall', { min: 0, max: 20, step: 0.1 });
        boatFolder.addBinding(this._params, 'creakThreshold', { min: 0, max: 2, step: 0.01 });
        boatFolder.addBinding(this._params, 'creakTurnReference', { min: 0.1, max: 3, step: 0.01 });
        boatFolder.addBinding(this._params, 'creakMinDelay', { min: 0, max: 10, step: 0.1 });
        boatFolder.addBinding(this._params, 'creakMaxDelay', { min: 0, max: 10, step: 0.1 });
        boatFolder.addBinding(this._params, 'creakMaxGain', { min: 0, max: 2, step: 0.01 });
    }

    public get stress(): number {
        return this._stress;
    }
}

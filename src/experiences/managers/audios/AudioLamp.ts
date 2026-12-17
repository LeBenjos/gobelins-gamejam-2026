import { SoundId } from '@/constants/SoundId';
import BoatModel from '@/models/BoatModel';
import LampModel from '@/models/LampModel';
import AngleUtils from '@/utils/AngleUtils';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';
import type { AudioPlayVolume } from './AudioBoat';
import AudioLoop, { type AudioGetBuffer } from './AudioLoop';

interface AudioLampParams {
    crankReference: number;
    crankRise: number;
    crankFall: number;
    crankGain: number;
    crankGainSlope: number;
    crankBaseRate: number;
    crankRateSlope: number;
    coastGain: number;
    coastExponent: number;
    coastCrankFade: number;
    coastBaseRate: number;
    coastRateSlope: number;
    lowChargeRearm: number;
    squeakReference: number;
    squeakRise: number;
    squeakFall: number;
    squeakThreshold: number;
    squeakBaseGain: number;
    squeakGainSlope: number;
    squeakBaseRate: number;
    squeakRateSlope: number;
}

export default class AudioLamp {
    private static readonly _SQUEAK_GAIN_TIME_CONSTANT: number = 0.04;
    private static readonly _DEFAULT_PARAMS: AudioLampParams = {
        crankReference: 6,
        crankRise: 8,
        crankFall: 2.5,
        crankGain: 2,
        crankGainSlope: 1.6,
        crankBaseRate: 0.85,
        crankRateSlope: 0.45,
        coastGain: 3,
        coastExponent: 0.7,
        coastCrankFade: 1.5,
        coastBaseRate: 0.6,
        coastRateSlope: 0.5,
        lowChargeRearm: 0.5,
        squeakReference: 1.2,
        squeakRise: 10,
        squeakFall: 6,
        squeakThreshold: 0.03,
        squeakBaseGain: 0.09,
        squeakGainSlope: 0.2,
        squeakBaseRate: 0.85,
        squeakRateSlope: 0.3,
    };

    private readonly _params: AudioLampParams = { ...AudioLamp._DEFAULT_PARAMS };
    private readonly _play: AudioPlayVolume;
    private readonly _crank: AudioLoop;
    private readonly _coast: AudioLoop;
    private readonly _squeak: AudioLoop;
    private _cranking = 0;
    private _turning = 0;
    private _relativeAngle = 0;
    private _hasRelativeAngle = false;
    private _isLowChargeArmed = true;

    constructor(context: AudioContext, output: AudioNode, getBuffer: AudioGetBuffer, play: AudioPlayVolume) {
        this._play = play;
        this._crank = new AudioLoop(context, output, SoundId.LAMP_CRANK, getBuffer);
        this._coast = new AudioLoop(context, output, SoundId.LAMP_COAST, getBuffer);
        this._squeak = new AudioLoop(
            context,
            output,
            SoundId.LAMP_SQUEAK,
            getBuffer,
            AudioLamp._SQUEAK_GAIN_TIME_CONSTANT
        );
    }

    public update(dt: number, crankSpeed: number, isActive: boolean): void {
        if (!isActive) {
            this._silence();
            return;
        }
        this._updateCrank(dt, crankSpeed);
        this._updateCoast();
        this._updateSqueak(dt);
        this._updateLowCharge();
    }

    private _silence(): void {
        this._cranking = 0;
        this._turning = 0;
        this._hasRelativeAngle = false;
        this._isLowChargeArmed = true;
        this._crank.update(0, this._params.crankBaseRate);
        this._coast.update(0, this._params.coastBaseRate);
        this._squeak.update(0, this._params.squeakBaseRate);
    }

    private _updateCrank(dt: number, crankSpeed: number): void {
        const { crankReference, crankRise, crankFall, crankGain, crankGainSlope, crankBaseRate, crankRateSlope } =
            this._params;
        const target = crankReference > 0 ? MathUtils.clamp(Math.abs(crankSpeed) / crankReference, 0, 1) : 0;
        this._cranking = MathUtils.damp(this._cranking, target, target > this._cranking ? crankRise : crankFall, dt);
        this._crank.update(
            Math.min(1, crankGainSlope * this._cranking) * crankGain,
            crankBaseRate + crankRateSlope * this._cranking
        );
    }

    private _updateCoast(): void {
        const { coastGain, coastExponent, coastCrankFade, coastBaseRate, coastRateSlope } = this._params;
        const charge = LampModel.isOverloaded ? 0 : LampModel.charge;
        const crankFade = 1 - Math.min(1, coastCrankFade * this._cranking);
        this._coast.update(
            Math.pow(charge, coastExponent) * crankFade * coastGain,
            coastBaseRate + coastRateSlope * charge
        );
    }

    private _updateSqueak(dt: number): void {
        const params = this._params;
        const relativeAngle = AngleUtils.Wrap(LampModel.angle - BoatModel.heading);
        const turnSpeed =
            this._hasRelativeAngle && dt > 0 ? Math.abs(AngleUtils.Wrap(relativeAngle - this._relativeAngle)) / dt : 0;
        this._relativeAngle = relativeAngle;
        this._hasRelativeAngle = true;
        const target = params.squeakReference > 0 ? Math.min(1, turnSpeed / params.squeakReference) : 0;
        const response = target > this._turning ? params.squeakRise : params.squeakFall;
        this._turning = MathUtils.damp(this._turning, target, response, dt);
        const gain =
            this._turning > params.squeakThreshold ? params.squeakBaseGain + params.squeakGainSlope * this._turning : 0;
        this._squeak.update(gain, params.squeakBaseRate + params.squeakRateSlope * this._turning);
    }

    private _updateLowCharge(): void {
        if (LampModel.charge > this._params.lowChargeRearm) this._isLowChargeArmed = true;
        if (!this._isLowChargeArmed || !LampModel.isLowCharge || LampModel.charge <= 0) return;
        this._isLowChargeArmed = false;
        this._play(SoundId.LAMP_LOW_CHARGE, 1);
    }

    public setupDebug(folder: FolderApi): void {
        const lampFolder = folder.addFolder({ title: 'Lamp', expanded: false });
        lampFolder.addBinding(this, 'cranking', { readonly: true });
        lampFolder.addBinding(this, 'turning', { readonly: true });
        lampFolder.addBinding(this._params, 'crankReference', { min: 0.5, max: 20, step: 0.1 });
        lampFolder.addBinding(this._params, 'crankFall', { min: 0, max: 10, step: 0.1 });
        lampFolder.addBinding(this._params, 'crankGain', { min: 0, max: 4, step: 0.01 });
        lampFolder.addBinding(this._params, 'coastGain', { min: 0, max: 6, step: 0.01 });
        lampFolder.addBinding(this._params, 'lowChargeRearm', { min: 0, max: 1, step: 0.01 });
        lampFolder.addBinding(this._params, 'squeakReference', { min: 0.1, max: 5, step: 0.05 });
        lampFolder.addBinding(this._params, 'squeakBaseGain', { min: 0, max: 1, step: 0.01 });
        lampFolder.addBinding(this._params, 'squeakGainSlope', { min: 0, max: 1, step: 0.01 });
    }

    public get cranking(): number {
        return this._cranking;
    }

    public get turning(): number {
        return this._turning;
    }
}

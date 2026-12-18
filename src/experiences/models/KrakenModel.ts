import { KrakenEyeState } from '@/constants/KrakenEyeState';
import { KrakenPhase } from '@/constants/KrakenPhase';
import { ZoneId } from '@/constants/ZoneId';
import BoatModel from '@/models/BoatModel';
import HullModel from '@/models/HullModel';
import LighthouseModel from '@/models/LighthouseModel';
import ZoneModel from '@/models/ZoneModel';
import { Action } from '@benjos/cookware';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

interface KrakenParams {
    firstClosedDuration: number;
    minClosedDuration: number;
    maxClosedDuration: number;
    warningDuration: number;
    minOpenDuration: number;
    maxOpenDuration: number;
    reactionTime: number;
    speedMargin: number;
    eyeAhead: number;
    eyeFollow: number;
    openResponse: number;
    closeResponse: number;
    glimmer: number;
    pulseDecay: number;
    swallowProgress: number;
}

class KrakenModel {
    private static readonly _WARNING_BEATS: number = 3;
    private static readonly _DEFAULT_PARAMS: KrakenParams = {
        firstClosedDuration: 4,
        minClosedDuration: 4,
        maxClosedDuration: 7,
        warningDuration: 2.4,
        minOpenDuration: 2.5,
        maxOpenDuration: 4,
        reactionTime: 0.4,
        speedMargin: 0.4,
        eyeAhead: 6,
        eyeFollow: 2,
        openResponse: 8,
        closeResponse: 3,
        glimmer: 0.12,
        pulseDecay: 4,
        swallowProgress: 0.8,
    };

    private readonly _params: KrakenParams = { ...KrakenModel._DEFAULT_PARAMS };
    private _phase: KrakenPhase = KrakenPhase.DORMANT;
    private _eyeState: KrakenEyeState = KrakenEyeState.CLOSED;
    private _eyeTime = 0;
    private _eyeDuration = 0;
    private _beat = 0;
    private _openness = 0;
    private _pulse = 0;
    private _eyeX = 0;
    private _eyeZ = 0;
    private _eyeTargetX = 0;
    private _eyeTargetZ = 0;
    private _eyeHeading = 0;
    private _hasSeized = false;
    public readonly onPhaseChange = new Action<[KrakenPhase]>();
    public readonly onEyeBeat = new Action<[number]>();
    public readonly onEyeOpen = new Action();
    public readonly onEyeClose = new Action();
    public readonly onSeize = new Action();

    public reset(): void {
        this._phase = KrakenPhase.DORMANT;
        this._hasSeized = false;
        this._openness = 0;
        this._pulse = 0;
        this._setEyeState(KrakenEyeState.CLOSED, this._params.firstClosedDuration);
        this._placeEye();
    }

    private _getLighthouseDistance(): number {
        return Math.hypot(LighthouseModel.x - BoatModel.x, LighthouseModel.z - BoatModel.z);
    }

    private _updatePhase(): void {
        if (ZoneModel.currentZone !== ZoneId.KRAKEN) return;
        if (this._phase === KrakenPhase.DORMANT) this._setPhase(KrakenPhase.TENTACLES);
        if (this._phase === KrakenPhase.TENTACLES && this._getLighthouseDistance() <= ZoneModel.krakenWatchRadius)
            this._startWatch();
    }

    private _setPhase(phase: KrakenPhase): void {
        this._phase = phase;
        this.onPhaseChange.execute(phase);
    }

    private _startWatch(): void {
        this._setEyeState(KrakenEyeState.CLOSED, this._params.firstClosedDuration);
        this._placeEye();
        this._setPhase(KrakenPhase.WATCH);
    }

    private _setEyeState(state: KrakenEyeState, duration: number): void {
        this._eyeState = state;
        this._eyeTime = 0;
        this._eyeDuration = duration;
        this._beat = 0;
    }

    private _updateEye(dt: number): void {
        this._eyeTime += dt;
        if (this._eyeState === KrakenEyeState.WARNING) this._updateBeats();
        if (this._eyeState === KrakenEyeState.OPEN) this._watchBoat();
        if (this._eyeTime >= this._eyeDuration) this._nextEyeState();
    }

    private _updateBeats(): void {
        const beatDuration = this._eyeDuration / KrakenModel._WARNING_BEATS;
        while (this._beat < KrakenModel._WARNING_BEATS && this._eyeTime >= this._beat * beatDuration) {
            this._pulse = 1;
            this.onEyeBeat.execute(this._beat);
            this._beat++;
        }
    }

    private _watchBoat(): void {
        if (this._hasSeized || this._eyeTime < this._params.reactionTime) return;
        if (BoatModel.speed > this.speedLimit) this._seize();
    }

    private _seize(): void {
        this._hasSeized = true;
        HullModel.wreck();
        this.onSeize.execute();
    }

    private _nextEyeState(): void {
        const { minClosedDuration, maxClosedDuration, warningDuration, minOpenDuration, maxOpenDuration } =
            this._params;
        switch (this._eyeState) {
            case KrakenEyeState.CLOSED:
                this._setEyeState(KrakenEyeState.WARNING, warningDuration);
                break;
            case KrakenEyeState.WARNING:
                this._setEyeState(KrakenEyeState.OPEN, MathUtils.randFloat(minOpenDuration, maxOpenDuration));
                this.onEyeOpen.execute();
                break;
            case KrakenEyeState.OPEN:
                this._setEyeState(KrakenEyeState.CLOSED, MathUtils.randFloat(minClosedDuration, maxClosedDuration));
                this.onEyeClose.execute();
                break;
        }
    }

    private _placeEye(): void {
        this._eyeHeading = BoatModel.heading;
        this._updateEyeTarget();
        this._eyeX = this._eyeTargetX;
        this._eyeZ = this._eyeTargetZ;
    }

    private _updateEyeTarget(): void {
        const eyeAhead = this._hasSeized ? 0 : this._params.eyeAhead;
        this._eyeTargetX = BoatModel.x + Math.sin(this._eyeHeading) * eyeAhead;
        this._eyeTargetZ = BoatModel.z + Math.cos(this._eyeHeading) * eyeAhead;
    }

    private _updateEyeLook(dt: number): void {
        const { openResponse, closeResponse, glimmer, pulseDecay, eyeFollow } = this._params;
        const target = this._getOpennessTarget(glimmer);
        const response = target > this._openness ? openResponse : closeResponse;
        this._openness = MathUtils.damp(this._openness, target, response, dt);
        this._pulse = Math.max(0, this._pulse - pulseDecay * dt);
        this._eyeHeading = MathUtils.damp(this._eyeHeading, BoatModel.heading, eyeFollow, dt);
        this._updateEyeTarget();
        this._eyeX = MathUtils.damp(this._eyeX, this._eyeTargetX, eyeFollow, dt);
        this._eyeZ = MathUtils.damp(this._eyeZ, this._eyeTargetZ, eyeFollow, dt);
    }

    private _getOpennessTarget(glimmer: number): number {
        if (this._hasSeized) return BoatModel.sinkProgress < this._params.swallowProgress ? 1 : 0;
        if (this._phase !== KrakenPhase.WATCH) return 0;
        if (this._eyeState === KrakenEyeState.OPEN) return 1;
        if (this._eyeState === KrakenEyeState.WARNING) return glimmer * this._pulse;
        return 0;
    }

    public update(dt: number): void {
        this._updatePhase();
        if (this._phase === KrakenPhase.WATCH) this._updateEye(dt);
        this._updateEyeLook(dt);
    }

    public dismiss(dt: number): void {
        if (this._eyeState !== KrakenEyeState.CLOSED) this._setEyeState(KrakenEyeState.CLOSED, Infinity);
        this._phase = KrakenPhase.DORMANT;
        this._updateEyeLook(dt);
    }

    public drag(dt: number): void {
        if (this._phase === KrakenPhase.DORMANT) {
            this.dismiss(dt);
            return;
        }
        this._hasSeized = true;
        this._updateEyeLook(dt);
    }

    public setupDebug(folder: FolderApi): void {
        const krakenFolder = folder.addFolder({ title: 'Kraken Model', expanded: false });
        krakenFolder.addBinding(this, 'phase', { readonly: true });
        krakenFolder.addBinding(this, 'eyeState', { readonly: true });
        krakenFolder.addBinding(this._params, 'firstClosedDuration', { min: 0, max: 15, step: 0.1 });
        krakenFolder.addBinding(this._params, 'minClosedDuration', { min: 0.5, max: 15, step: 0.1 });
        krakenFolder.addBinding(this._params, 'maxClosedDuration', { min: 0.5, max: 15, step: 0.1 });
        krakenFolder.addBinding(this._params, 'warningDuration', { min: 0.3, max: 6, step: 0.1 });
        krakenFolder.addBinding(this._params, 'minOpenDuration', { min: 0.5, max: 10, step: 0.1 });
        krakenFolder.addBinding(this._params, 'maxOpenDuration', { min: 0.5, max: 10, step: 0.1 });
        krakenFolder.addBinding(this._params, 'reactionTime', { min: 0, max: 3, step: 0.05 });
        krakenFolder.addBinding(this._params, 'speedMargin', { min: 0, max: 3, step: 0.05 });
        krakenFolder.addBinding(this._params, 'eyeAhead', { min: -20, max: 20, step: 0.5 });
        krakenFolder.addBinding(this._params, 'eyeFollow', { min: 0.05, max: 10, step: 0.05 });
        krakenFolder.addBinding(this._params, 'openResponse', { min: 0.5, max: 30, step: 0.5 });
        krakenFolder.addBinding(this._params, 'closeResponse', { min: 0.5, max: 30, step: 0.5 });
        krakenFolder.addBinding(this._params, 'glimmer', { min: 0, max: 1, step: 0.01 });
        krakenFolder.addBinding(this._params, 'pulseDecay', { min: 0.5, max: 20, step: 0.5 });
        krakenFolder.addBinding(this._params, 'swallowProgress', { min: 0, max: 1, step: 0.01 });
    }

    public get phase(): KrakenPhase {
        return this._phase;
    }

    public get eyeState(): KrakenEyeState {
        return this._eyeState;
    }

    public get isWatching(): boolean {
        return this._phase === KrakenPhase.WATCH && this._eyeState === KrakenEyeState.OPEN;
    }

    public get hasSeized(): boolean {
        return this._hasSeized;
    }

    public get eyeOpenness(): number {
        return this._openness;
    }

    public get eyePulse(): number {
        return this._pulse;
    }

    public get eyeX(): number {
        return this._eyeX;
    }

    public get eyeZ(): number {
        return this._eyeZ;
    }

    public get speedLimit(): number {
        return BoatModel.minSpeed + this._params.speedMargin;
    }

    public get eyeAhead(): number {
        return this._params.eyeAhead;
    }

    public get eyeHeading(): number {
        return this._eyeHeading;
    }
}

export default new KrakenModel();

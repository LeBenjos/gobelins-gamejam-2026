import { KrakenPhase } from '@/constants/KrakenPhase';
import { SoundId } from '@/constants/SoundId';
import { TentaclePhase } from '@/constants/TentaclePhase';
import { ZoneId } from '@/constants/ZoneId';
import BoatModel from '@/models/BoatModel';
import KrakenModel from '@/models/KrakenModel';
import TentaclesModel, { type Tentacle } from '@/models/TentaclesModel';
import ZoneModel from '@/models/ZoneModel';
import { MathUtils, Vector3 } from 'three';
import type { FolderApi } from 'tweakpane';
import AudioBoat from './AudioBoat';
import type AudioEmitter from './AudioEmitter';
import type { AudioCreateEmitter } from './AudioHazards';
import AudioLoop, { type AudioGetBuffer } from './AudioLoop';
import AudioVariants from './AudioVariants';
import type { VoiceOptions } from './AudioVoices';

export type AudioPlaySound = (id: SoundId, options: Readonly<VoiceOptions>) => void;
export type AudioPlaySoundAt = (id: SoundId, x: number, y: number, z: number) => void;

interface TentacleVoice {
    readonly stream: AudioEmitter;
    phase: TentaclePhase;
    isAbove: boolean;
    crossingTime: number;
    surfaceX: number;
    surfaceZ: number;
}

interface AudioKrakenParams {
    presenceLevel: number;
    presenceWatchLevel: number;
    wakeLevel: number;
    underwaterLevel: number;
    beatLevel: number;
    beatGrowth: number;
    gazeLevel: number;
    gazeDangerRate: number;
    streamLevel: number;
    streamHeight: number;
    crossingCooldown: number;
    roarDelay: number;
    crushMinInterval: number;
    crushMaxInterval: number;
    crushMinRate: number;
    crushMaxRate: number;
    crushPan: number;
    crushEnd: number;
}

export default class AudioKraken {
    private static readonly _PRESENCE_FADE_TIME: number = 1.5;
    private static readonly _GAZE_FADE_TIME: number = 0.15;
    private static readonly _MAX_CUTOFF: number = 20000;
    private static readonly _BODY_ALONG: number = 0.6;
    private static readonly _STRIKE_ALONG: number = 0.85;
    private static readonly _EMERGE_IDS: readonly SoundId[] = [
        SoundId.KRAKEN_EMERGE_1,
        SoundId.KRAKEN_EMERGE_2,
        SoundId.KRAKEN_EMERGE_3,
    ];
    private static readonly _SLAM_IDS: readonly SoundId[] = [
        SoundId.KRAKEN_SLAM_1,
        SoundId.KRAKEN_SLAM_2,
        SoundId.KRAKEN_SLAM_3,
    ];
    private static readonly _SUBMERGE_IDS: readonly SoundId[] = [SoundId.KRAKEN_SUBMERGE_1, SoundId.KRAKEN_SUBMERGE_2];
    private static readonly _DEFAULT_PARAMS: AudioKrakenParams = {
        presenceLevel: 0.7,
        presenceWatchLevel: 1,
        wakeLevel: 1,
        underwaterLevel: 1,
        beatLevel: 0.7,
        beatGrowth: 0.15,
        gazeLevel: 1,
        gazeDangerRate: 0.25,
        streamLevel: 1,
        streamHeight: 1.5,
        crossingCooldown: 0.4,
        roarDelay: 0.2,
        crushMinInterval: 0.35,
        crushMaxInterval: 0.8,
        crushMinRate: 0.55,
        crushMaxRate: 0.75,
        crushPan: 0.6,
        crushEnd: 0.6,
    };

    private readonly _params: AudioKrakenParams = { ...AudioKraken._DEFAULT_PARAMS };
    private readonly _createEmitter: AudioCreateEmitter;
    private readonly _playSound: AudioPlaySound;
    private readonly _playSoundAt: AudioPlaySoundAt;
    private readonly _presence: AudioLoop;
    private readonly _gaze: AudioLoop;
    private readonly _tentacleVoices: TentacleVoice[] = [];
    private readonly _emerges = new AudioVariants(AudioKraken._EMERGE_IDS);
    private readonly _slams = new AudioVariants(AudioKraken._SLAM_IDS);
    private readonly _submerges = new AudioVariants(AudioKraken._SUBMERGE_IDS);
    private readonly _creaks = new AudioVariants(AudioBoat.CREAKS);
    private readonly _point = new Vector3();
    private readonly _voiceOptions: VoiceOptions = {
        volume: 1,
        pan: 0,
        rate: 1,
        cutoff: AudioKraken._MAX_CUTOFF,
        delay: 0,
    };
    private _crushTime = 0;

    constructor(
        context: AudioContext,
        output: AudioNode,
        getBuffer: AudioGetBuffer,
        createEmitter: AudioCreateEmitter,
        playSound: AudioPlaySound,
        playSoundAt: AudioPlaySoundAt
    ) {
        this._createEmitter = createEmitter;
        this._playSound = playSound;
        this._playSoundAt = playSoundAt;
        this._presence = new AudioLoop(
            context,
            output,
            SoundId.KRAKEN_PRESENCE,
            getBuffer,
            AudioKraken._PRESENCE_FADE_TIME
        );
        this._gaze = new AudioLoop(context, output, SoundId.KRAKEN_EYE_GAZE, getBuffer, AudioKraken._GAZE_FADE_TIME);
    }

    private _generateTentacleVoices(): void {
        for (let index = 0; index < TentaclesModel.poolSize; index++) {
            this._tentacleVoices.push({
                stream: this._createEmitter(SoundId.KRAKEN_STREAM),
                phase: TentaclePhase.IDLE,
                isAbove: false,
                crossingTime: 0,
                surfaceX: 0,
                surfaceZ: 0,
            });
        }
    }

    public playPhase(phase: KrakenPhase): void {
        const { wakeLevel, underwaterLevel } = this._params;
        if (phase === KrakenPhase.TENTACLES) this._play(SoundId.KRAKEN_WAKE, wakeLevel, 1);
        if (phase === KrakenPhase.WATCH) this._play(SoundId.KRAKEN_UNDERWATER, underwaterLevel, 1);
    }

    public playEyeBeat(beat: number): void {
        const { beatLevel, beatGrowth } = this._params;
        this._play(SoundId.KRAKEN_EYE_BEAT, beatLevel + beatGrowth * beat, 1);
    }

    public playEyeOpen(): void {
        this._play(SoundId.KRAKEN_EYE_OPEN, 1, 1);
    }

    public playEyeClose(): void {
        this._play(SoundId.KRAKEN_EYE_CLOSE, 1, 1);
    }

    public playRoar(): void {
        this._play(SoundId.KRAKEN_ROAR, 1, 1, this._params.roarDelay);
    }

    public playSlam(tentacle: Readonly<Tentacle>): void {
        TentaclesModel.getPoint(tentacle, AudioKraken._STRIKE_ALONG, this._point);
        this._playSoundAt(this._slams.next(), this._point.x, 0, this._point.z);
    }

    private _play(id: SoundId, volume: number, rate: number, delay = 0, pan = 0): void {
        const options = this._voiceOptions;
        options.volume = volume;
        options.pan = pan;
        options.rate = rate;
        options.cutoff = AudioKraken._MAX_CUTOFF;
        options.delay = delay;
        this._playSound(id, options);
    }

    public update(dt: number, isActive: boolean): void {
        if (this._tentacleVoices.length === 0) this._generateTentacleVoices();
        if (!isActive) {
            this._silence();
            return;
        }
        this._updatePresence();
        this._updateGaze();
        this._updateTentacles(dt);
        this._updateCrush(dt);
    }

    private _silence(): void {
        this._presence.update(0, 1);
        this._gaze.update(0, 1);
        for (const voice of this._tentacleVoices) {
            voice.stream.drive(0, 0, 0, 0);
            voice.phase = TentaclePhase.IDLE;
            voice.isAbove = false;
        }
        this._crushTime = this._params.crushMinInterval;
    }

    private _updatePresence(): void {
        const { presenceLevel, presenceWatchLevel } = this._params;
        const level = KrakenModel.phase === KrakenPhase.WATCH ? presenceWatchLevel : presenceLevel;
        this._presence.update(ZoneModel.getBoatWeight(ZoneId.KRAKEN) * level, 1);
    }

    private _updateGaze(): void {
        const { gazeLevel, gazeDangerRate } = this._params;
        const danger = MathUtils.smoothstep(BoatModel.speed, BoatModel.minSpeed, KrakenModel.speedLimit);
        this._gaze.update(KrakenModel.eyeOpenness * gazeLevel, 1 + gazeDangerRate * danger);
    }

    private _updateTentacles(dt: number): void {
        const tentacles = TentaclesModel.tentacles;
        for (let index = 0; index < this._tentacleVoices.length; index++) {
            const tentacle = tentacles[index];
            const voice = this._tentacleVoices[index];
            if (!tentacle || !voice) continue;
            if (tentacle.phase !== voice.phase) this._playPhaseChange(tentacle);
            voice.phase = tentacle.phase;
            this._updateSurface(tentacle, voice, dt);
        }
    }

    private _playPhaseChange(tentacle: Readonly<Tentacle>): void {
        switch (tentacle.phase) {
            case TentaclePhase.REAR:
                this._playAlong(tentacle, SoundId.KRAKEN_REAR, AudioKraken._BODY_ALONG);
                break;
            case TentaclePhase.SLAM:
                this._playAlong(tentacle, SoundId.KRAKEN_WHIP, 1);
                break;
            case TentaclePhase.WRAP:
                this._playSoundAt(SoundId.KRAKEN_WRAP, BoatModel.x, 0, BoatModel.z);
                break;
        }
    }

    private _playAlong(tentacle: Readonly<Tentacle>, id: SoundId, along: number): void {
        TentaclesModel.getPoint(tentacle, along, this._point);
        this._playSoundAt(id, this._point.x, Math.max(this._point.y, 0), this._point.z);
    }

    private _updateSurface(tentacle: Readonly<Tentacle>, voice: TentacleVoice, dt: number): void {
        const { crossingCooldown, streamLevel, streamHeight } = this._params;
        const along = tentacle.phase === TentaclePhase.IDLE ? -1 : TentaclesModel.getSurfaceAlong(tentacle);
        const isAbove = along >= 0;
        if (isAbove) {
            TentaclesModel.getPoint(tentacle, along, this._point);
            voice.surfaceX = this._point.x;
            voice.surfaceZ = this._point.z;
        }
        voice.crossingTime += dt;
        if (isAbove !== voice.isAbove && voice.crossingTime >= crossingCooldown) {
            const id = isAbove ? this._emerges.next() : this._submerges.next();
            this._playSoundAt(id, voice.surfaceX, 0, voice.surfaceZ);
            voice.isAbove = isAbove;
            voice.crossingTime = 0;
        }
        const exposure = isAbove ? 1 - along : 0;
        voice.stream.drive(exposure * streamLevel, voice.surfaceX, streamHeight, voice.surfaceZ);
    }

    private _updateCrush(dt: number): void {
        const { crushMinInterval, crushMaxInterval, crushMinRate, crushMaxRate, crushPan, crushEnd } = this._params;
        if (!this._isWrapping() || BoatModel.sinkProgress >= crushEnd) return;
        this._crushTime -= dt;
        if (this._crushTime > 0) return;
        this._crushTime = MathUtils.randFloat(crushMinInterval, crushMaxInterval);
        const rate = MathUtils.randFloat(crushMinRate, crushMaxRate);
        this._play(this._creaks.next(), 1, rate, 0, MathUtils.randFloatSpread(2 * crushPan));
    }

    private _isWrapping(): boolean {
        for (const tentacle of TentaclesModel.tentacles) if (tentacle.phase === TentaclePhase.WRAP) return true;
        return false;
    }

    public setupDebug(folder: FolderApi): void {
        const krakenFolder = folder.addFolder({ title: 'Kraken', expanded: false });
        krakenFolder.addBinding(this._params, 'presenceLevel', { min: 0, max: 3, step: 0.01 });
        krakenFolder.addBinding(this._params, 'presenceWatchLevel', { min: 0, max: 3, step: 0.01 });
        krakenFolder.addBinding(this._params, 'wakeLevel', { min: 0, max: 3, step: 0.01 });
        krakenFolder.addBinding(this._params, 'underwaterLevel', { min: 0, max: 3, step: 0.01 });
        krakenFolder.addBinding(this._params, 'beatLevel', { min: 0, max: 3, step: 0.01 });
        krakenFolder.addBinding(this._params, 'beatGrowth', { min: 0, max: 1, step: 0.01 });
        krakenFolder.addBinding(this._params, 'gazeLevel', { min: 0, max: 3, step: 0.01 });
        krakenFolder.addBinding(this._params, 'gazeDangerRate', { min: 0, max: 1, step: 0.01 });
        krakenFolder.addBinding(this._params, 'streamLevel', { min: 0, max: 3, step: 0.01 });
        krakenFolder.addBinding(this._params, 'streamHeight', { min: 0, max: 10, step: 0.1 });
        krakenFolder.addBinding(this._params, 'crossingCooldown', { min: 0, max: 2, step: 0.05 });
        krakenFolder.addBinding(this._params, 'roarDelay', { min: 0, max: 2, step: 0.01 });
        krakenFolder.addBinding(this._params, 'crushMinInterval', { min: 0.05, max: 3, step: 0.05 });
        krakenFolder.addBinding(this._params, 'crushMaxInterval', { min: 0.05, max: 3, step: 0.05 });
        krakenFolder.addBinding(this._params, 'crushMinRate', { min: 0.25, max: 2, step: 0.01 });
        krakenFolder.addBinding(this._params, 'crushMaxRate', { min: 0.25, max: 2, step: 0.01 });
        krakenFolder.addBinding(this._params, 'crushPan', { min: 0, max: 1, step: 0.01 });
        krakenFolder.addBinding(this._params, 'crushEnd', { min: 0, max: 1, step: 0.01 });
    }
}

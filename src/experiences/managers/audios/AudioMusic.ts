import type { MusicId } from '@/constants/MusicId';
import type { MusicLayerId } from '@/constants/MusicLayerId';
import MusicRegistry, { type MusicData, type MusicLayerData } from '@/registries/MusicRegistry';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

export type MusicGetBuffer = (id: MusicId | MusicLayerId) => AudioBuffer;

interface MusicTrackLayer {
    readonly data: Readonly<MusicLayerData>;
    readonly gain: GainNode;
    readonly source: AudioBufferSourceNode;
    appliedTarget: number;
    isAppearing: boolean;
    nextToggleTime: number;
}

interface MusicTrack {
    readonly fade: GainNode;
    readonly volume: GainNode;
    readonly layers: MusicTrackLayer[];
    source: AudioBufferSourceNode | null;
    musicId: MusicId | null;
    music: Readonly<MusicData> | null;
    startTime: number;
}

interface AudioMusicParams {
    minRestLoops: number;
    maxRestLoops: number;
    minAppearLoops: number;
    maxAppearLoops: number;
}

export default class AudioMusic {
    private static readonly _CURVE_LENGTH: number = 64;
    private static readonly _SCHEDULE_AHEAD: number = 0.05;
    private static readonly _MIN_FADE_DURATION: number = 0.01;
    private static readonly _LAYER_SMOOTHING_TIME: number = 1;
    private static readonly _LAYER_TARGET_EPSILON: number = 0.005;
    private static readonly _NO_MUSIC: string = 'NONE';
    private static readonly _FADE_IN_CURVE: Float32Array = AudioMusic._CreateCurve(true);
    private static readonly _FADE_OUT_CURVE: Float32Array = AudioMusic._CreateCurve(false);
    private static readonly _LOOP_EPSILON: number = 0.001;
    private static readonly _DEFAULT_PARAMS: AudioMusicParams = {
        minRestLoops: 2,
        maxRestLoops: 4,
        minAppearLoops: 1,
        maxAppearLoops: 2,
    };

    private readonly _params: AudioMusicParams = { ...AudioMusic._DEFAULT_PARAMS };

    private readonly _context: AudioContext;
    private readonly _getBuffer: MusicGetBuffer;
    private readonly _tracks: readonly [MusicTrack, MusicTrack];
    private _currentTrack: MusicTrack | null = null;
    private _targetId: MusicId | null = null;
    private _transitionEndTime = 0;
    private _intensity = 0;

    constructor(context: AudioContext, output: AudioNode, getBuffer: MusicGetBuffer) {
        this._context = context;
        this._getBuffer = getBuffer;
        this._tracks = this._generateTracks(output);
    }

    private static _CreateCurve(isFadeIn: boolean): Float32Array {
        const curve = new Float32Array(AudioMusic._CURVE_LENGTH);
        for (let i = 0; i < curve.length; i++) {
            const angle = (i / (curve.length - 1)) * Math.PI * 0.5;
            curve[i] = isFadeIn ? Math.sin(angle) : Math.cos(angle);
        }
        return curve;
    }

    private _generateTracks(output: AudioNode): [MusicTrack, MusicTrack] {
        return [this._generateTrack(output), this._generateTrack(output)];
    }

    private _generateTrack(output: AudioNode): MusicTrack {
        const fade = this._context.createGain();
        const volume = this._context.createGain();
        fade.gain.value = 0;
        fade.connect(volume);
        volume.connect(output);
        return { fade, volume, layers: [], source: null, musicId: null, music: null, startTime: 0 };
    }

    public update(targetId: MusicId | null, intensity: number): void {
        this._targetId = targetId;
        this._intensity = MathUtils.clamp(intensity, 0, 1);
        if (this._currentTrack) this._updateLayers(this._currentTrack);
        if (targetId === this.currentId) return;
        if (this._context.state !== 'running') return;
        if (this._context.currentTime < this._transitionEndTime) return;
        this._transitionTo(targetId);
    }

    private _transitionTo(targetId: MusicId | null): void {
        const outgoing = this._currentTrack;
        if (targetId === null) {
            if (outgoing) this._fadeOutNow(outgoing);
            this._currentTrack = null;
            return;
        }

        const music = MusicRegistry.get(targetId);
        const incoming = this._tracks[0] === outgoing ? this._tracks[1] : this._tracks[0];
        const startTime = outgoing ? this._getSwitchTime(outgoing) : this._getEarliestTime();
        const fadeDuration = Math.max(music.fadeDuration, AudioMusic._MIN_FADE_DURATION);
        const buffer = this._getBuffer(targetId);
        const offset = outgoing?.music?.isBarSynced ? (startTime - outgoing.startTime) % buffer.duration : 0;

        this._start(incoming, targetId, music, buffer, startTime, offset, fadeDuration);
        if (outgoing) this._fadeOut(outgoing, startTime, fadeDuration);
        this._currentTrack = incoming;
        this._transitionEndTime = startTime + fadeDuration;
    }

    private _getEarliestTime(): number {
        return this._context.currentTime + AudioMusic._SCHEDULE_AHEAD;
    }

    private _getSwitchTime(track: MusicTrack): number {
        const earliestTime = this._getEarliestTime();
        if (!track.music?.isBarSynced) return earliestTime;
        const barDuration = (60 / track.music.bpm) * track.music.beatsPerBar;
        const barCount = Math.ceil((earliestTime - track.startTime) / barDuration);
        return track.startTime + barCount * barDuration;
    }

    private _start(
        track: MusicTrack,
        musicId: MusicId,
        music: Readonly<MusicData>,
        buffer: AudioBuffer,
        startTime: number,
        offset: number,
        fadeDuration: number
    ): void {
        if (track.source) track.source.disconnect();
        const source = this._context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(track.fade);
        track.volume.gain.value = music.volume;
        this._scheduleFade(track, AudioMusic._FADE_IN_CURVE, startTime, fadeDuration);
        source.start(startTime, offset);
        track.source = source;
        track.musicId = musicId;
        track.music = music;
        track.startTime = startTime - offset;
        this._startLayers(track, music, startTime, offset);
    }

    private _fadeOutNow(track: MusicTrack): void {
        const fadeDuration = Math.max(track.music?.fadeDuration ?? 0, AudioMusic._MIN_FADE_DURATION);
        const startTime = this._getEarliestTime();
        this._fadeOut(track, startTime, fadeDuration);
        this._transitionEndTime = startTime + fadeDuration;
    }

    private _fadeOut(track: MusicTrack, startTime: number, fadeDuration: number): void {
        this._scheduleFade(track, AudioMusic._FADE_OUT_CURVE, startTime, fadeDuration);
        const stopTime = startTime + fadeDuration;
        if (track.source) track.source.stop(stopTime);
        for (const layer of track.layers) layer.source.stop(stopTime);
        track.musicId = null;
    }

    private _startLayers(track: MusicTrack, music: Readonly<MusicData>, startTime: number, offset: number): void {
        this._clearLayers(track);
        for (const data of music.layers) {
            const source = this._context.createBufferSource();
            source.buffer = this._getBuffer(data.id);
            source.loop = true;
            const layer: MusicTrackLayer = {
                data,
                gain: this._context.createGain(),
                source,
                appliedTarget: 0,
                isAppearing: false,
                nextToggleTime: this._getLoopTime(track, startTime, this._getRestLoops()),
            };
            layer.appliedTarget = this._getLayerTarget(layer);
            layer.gain.gain.value = layer.appliedTarget;
            layer.gain.connect(track.fade);
            source.connect(layer.gain);
            source.start(startTime, offset);
            track.layers.push(layer);
        }
    }

    private _getLoopTime(track: MusicTrack, fromTime: number, loopCount: number): number {
        const loopDuration = track.source?.buffer?.duration ?? 0;
        if (loopDuration <= 0) return Infinity;
        const loopIndex = Math.ceil((fromTime - track.startTime) / loopDuration - AudioMusic._LOOP_EPSILON);
        return track.startTime + (loopIndex + loopCount) * loopDuration;
    }

    private _getRestLoops(): number {
        return MathUtils.randInt(
            this._params.minRestLoops,
            Math.max(this._params.minRestLoops, this._params.maxRestLoops)
        );
    }

    private _getAppearLoops(): number {
        return MathUtils.randInt(
            this._params.minAppearLoops,
            Math.max(this._params.minAppearLoops, this._params.maxAppearLoops)
        );
    }

    private _updateAppearance(track: MusicTrack, layer: MusicTrackLayer, now: number): void {
        if (now < layer.nextToggleTime) return;
        layer.isAppearing = !layer.isAppearing;
        const loopCount = layer.isAppearing ? this._getAppearLoops() : this._getRestLoops();
        layer.nextToggleTime = this._getLoopTime(track, layer.nextToggleTime, loopCount);
    }

    private _clearLayers(track: MusicTrack): void {
        for (const layer of track.layers) {
            layer.source.disconnect();
            layer.gain.disconnect();
        }
        track.layers.length = 0;
    }

    private _updateLayers(track: MusicTrack): void {
        const now = this._context.currentTime;
        for (const layer of track.layers) {
            if (layer.data.isOccasional) this._updateAppearance(track, layer, now);
            const target = this._getLayerTarget(layer);
            if (Math.abs(target - layer.appliedTarget) <= AudioMusic._LAYER_TARGET_EPSILON) continue;
            layer.gain.gain.cancelScheduledValues(now);
            layer.gain.gain.setTargetAtTime(target, now, AudioMusic._LAYER_SMOOTHING_TIME);
            layer.appliedTarget = target;
        }
    }

    private _getLayerTarget(layer: MusicTrackLayer): number {
        if (layer.data.isOccasional && !layer.isAppearing) return 0;
        const { minIntensity, maxIntensity, volume } = layer.data;
        if (maxIntensity <= minIntensity) return this._intensity >= minIntensity ? volume : 0;
        return volume * MathUtils.smoothstep(this._intensity, minIntensity, maxIntensity);
    }

    private _scheduleFade(track: MusicTrack, curve: Float32Array, startTime: number, fadeDuration: number): void {
        const now = this._context.currentTime;
        const gain = track.fade.gain;
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(curve[0] ?? 0, now);
        gain.setValueCurveAtTime(curve, startTime, fadeDuration);
    }

    public setupDebug(folder: FolderApi): void {
        const musicFolder = folder.addFolder({ title: 'Music', expanded: true });
        musicFolder.addBinding(this, 'currentName', { readonly: true });
        musicFolder.addBinding(this, 'targetName', { readonly: true });
        musicFolder.addBinding(this, 'intensity', { readonly: true, format: (value: number) => value.toFixed(2) });
        musicFolder.addBinding(this, 'occasionalLayers', { readonly: true });
        musicFolder.addBinding(this._params, 'minRestLoops', { min: 0, max: 16, step: 1 });
        musicFolder.addBinding(this._params, 'maxRestLoops', { min: 0, max: 16, step: 1 });
        musicFolder.addBinding(this._params, 'minAppearLoops', { min: 1, max: 16, step: 1 });
        musicFolder.addBinding(this._params, 'maxAppearLoops', { min: 1, max: 16, step: 1 });
    }

    public get currentId(): MusicId | null {
        return this._currentTrack?.musicId ?? null;
    }

    public get intensity(): number {
        return this._intensity;
    }

    public get currentName(): string {
        return this.currentId ?? AudioMusic._NO_MUSIC;
    }

    public get targetName(): string {
        return this._targetId ?? AudioMusic._NO_MUSIC;
    }

    public get occasionalLayers(): string {
        const layers = this._currentTrack?.layers;
        if (!layers) return AudioMusic._NO_MUSIC;
        let text = '';
        for (const layer of layers) {
            if (!layer.data.isOccasional) continue;
            text += `${layer.data.id}: ${layer.isAppearing ? 'on' : 'off'} `;
        }
        return text || AudioMusic._NO_MUSIC;
    }
}

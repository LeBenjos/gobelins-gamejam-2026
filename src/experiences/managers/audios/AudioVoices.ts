import type { SoundData } from '@/registries/SoundRegistry';
import type { FolderApi } from 'tweakpane';
import type AudioSpatial from './AudioSpatial';
import type { SpatialNodes } from './AudioSpatial';

export interface VoiceOptions {
    volume: number;
    pan: number;
    rate: number;
    cutoff: number;
    delay: number;
}

interface AudioVoice {
    readonly gain: GainNode;
    readonly lowpass: BiquadFilterNode;
    readonly stereoPanner: StereoPannerNode;
    readonly spatialNodes: SpatialNodes;
    readonly onEnded: () => void;
    source: AudioBufferSourceNode | null;
    priority: number;
    startTime: number;
}

export default class AudioVoices {
    private static readonly _VOICE_COUNT: number = 24;

    private readonly _context: AudioContext;
    private readonly _spatial: AudioSpatial;
    private readonly _voices: readonly AudioVoice[];

    constructor(context: AudioContext, spatial: AudioSpatial) {
        this._context = context;
        this._spatial = spatial;
        this._voices = this._generateVoices();
    }

    private _generateVoices(): AudioVoice[] {
        const voices: AudioVoice[] = [];
        for (let i = 0; i < AudioVoices._VOICE_COUNT; i++) voices.push(this._generateVoice());
        return voices;
    }

    private _generateVoice(): AudioVoice {
        const filter = this._context.createBiquadFilter();
        const panner = this._context.createPanner();
        filter.connect(panner);
        const lowpass = this._context.createBiquadFilter();
        const stereoPanner = this._context.createStereoPanner();
        lowpass.type = 'lowpass';
        lowpass.connect(stereoPanner);
        const voice: AudioVoice = {
            gain: this._context.createGain(),
            lowpass,
            stereoPanner,
            spatialNodes: this._spatial.register(panner, filter),
            onEnded: () => this._release(voice),
            source: null,
            priority: 0,
            startTime: 0,
        };
        return voice;
    }

    public play(
        buffer: AudioBuffer,
        output: AudioNode,
        sound: Readonly<SoundData>,
        options: Readonly<VoiceOptions>
    ): void {
        const voice = this._takeVoice(sound.priority);
        if (!voice) return;
        voice.stereoPanner.pan.value = options.pan;
        voice.lowpass.frequency.value = options.cutoff;
        this._route(voice, voice.lowpass, voice.stereoPanner, output);
        this._start(voice, buffer, sound, options.volume, options.rate, options.delay);
    }

    public playAt(
        buffer: AudioBuffer,
        output: AudioNode,
        sound: Readonly<SoundData>,
        x: number,
        y: number,
        z: number
    ): void {
        const voice = this._takeVoice(sound.priority);
        if (!voice) return;
        const { panner, filter } = voice.spatialNodes;
        panner.refDistance = sound.refDistance;
        this._spatial.setPosition(voice.spatialNodes, x, y, z);
        this._route(voice, filter, panner, output);
        this._start(voice, buffer, sound, 1, 1, 0);
    }

    private _takeVoice(priority: number): AudioVoice | null {
        const voice = this._findVoice(priority);
        if (voice) this._stop(voice);
        return voice;
    }

    private _route(voice: AudioVoice, input: AudioNode, last: AudioNode, output: AudioNode): void {
        voice.gain.disconnect();
        voice.stereoPanner.disconnect();
        voice.spatialNodes.panner.disconnect();
        voice.gain.connect(input);
        last.connect(output);
    }

    private _start(
        voice: AudioVoice,
        buffer: AudioBuffer,
        sound: Readonly<SoundData>,
        volumeScale: number,
        rate: number,
        delay: number
    ): void {
        const source = this._context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * sound.pitchVariation);
        source.onended = voice.onEnded;
        source.connect(voice.gain);
        voice.gain.gain.value = sound.volume * volumeScale;
        voice.source = source;
        voice.priority = sound.priority;
        voice.startTime = this._context.currentTime + delay;
        source.start(voice.startTime);
    }

    public stopAll(): void {
        for (const voice of this._voices) this._stop(voice);
    }

    private _findVoice(priority: number): AudioVoice | null {
        let candidate: AudioVoice | null = null;
        for (const voice of this._voices) {
            if (!voice.source) return voice;
            if (voice.priority > priority) continue;
            if (!candidate || this._isWeaker(voice, candidate)) candidate = voice;
        }
        return candidate;
    }

    private _isWeaker(voice: AudioVoice, other: AudioVoice): boolean {
        if (voice.priority !== other.priority) return voice.priority < other.priority;
        return voice.startTime < other.startTime;
    }

    private _stop(voice: AudioVoice): void {
        if (!voice.source) return;
        voice.source.onended = null;
        voice.source.stop();
        this._release(voice);
    }

    private _release(voice: AudioVoice): void {
        if (!voice.source) return;
        voice.source.disconnect();
        voice.source = null;
    }

    public setupDebug(folder: FolderApi): void {
        const voicesFolder = folder.addFolder({ title: 'Voices', expanded: true });
        voicesFolder.addBinding(this, 'activeCount', { readonly: true, format: (value: number) => value.toFixed(0) });
        voicesFolder.addButton({ title: 'stopAll' }).on('click', () => this.stopAll());
    }

    public get activeCount(): number {
        let count = 0;
        for (const voice of this._voices) if (voice.source) count++;
        return count;
    }
}

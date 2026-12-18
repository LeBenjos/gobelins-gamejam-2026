import type { SoundData } from '@/registries/SoundRegistry';
import type AudioSpatial from './AudioSpatial';
import type { SpatialNodes } from './AudioSpatial';

export default class AudioEmitter {
    private static readonly _FADE_TIME: number = 0.08;
    private static readonly _SILENT: number = 0.001;

    private readonly _context: AudioContext;
    private readonly _spatial: AudioSpatial;
    private readonly _buffer: AudioBuffer;
    private readonly _sound: Readonly<SoundData>;
    private readonly _gain: GainNode;
    private readonly _spatialNodes: SpatialNodes;
    private _source: AudioBufferSourceNode | null = null;
    private _volume = 1;

    constructor(
        context: AudioContext,
        spatial: AudioSpatial,
        output: AudioNode,
        buffer: AudioBuffer,
        sound: Readonly<SoundData>
    ) {
        this._context = context;
        this._spatial = spatial;
        this._buffer = buffer;
        this._sound = sound;
        this._gain = this._generateGain();
        this._spatialNodes = this._generateSpatialNodes(output);
    }

    private _generateGain(): GainNode {
        const gain = this._context.createGain();
        gain.gain.value = 0;
        return gain;
    }

    private _generateSpatialNodes(output: AudioNode): SpatialNodes {
        const filter = this._context.createBiquadFilter();
        const panner = this._context.createPanner();
        this._gain.connect(filter);
        filter.connect(panner);
        panner.connect(output);
        panner.refDistance = this._sound.refDistance;
        return this._spatial.register(panner, filter);
    }

    public start(): void {
        if (this._source) return;
        const source = this._context.createBufferSource();
        source.buffer = this._buffer;
        source.loop = true;
        source.connect(this._gain);
        source.start(0, Math.random() * this._buffer.duration);
        this._source = source;
        this._fadeTo(this._getTargetGain());
    }

    public stop(): void {
        if (!this._source) return;
        this._fadeTo(0);
        this._source.stop(this._context.currentTime + AudioEmitter._FADE_TIME * 5);
        this._source = null;
    }

    public drive(volume: number, x: number, y: number, z: number): void {
        if (volume <= AudioEmitter._SILENT) {
            this.stop();
            return;
        }
        this.setPosition(x, y, z);
        this.setVolume(volume);
        this.start();
    }

    public setPosition(x: number, y: number, z: number): void {
        this._spatial.setPosition(this._spatialNodes, x, y, z);
    }

    public setVolume(volume: number): void {
        if (volume === this._volume) return;
        this._volume = volume;
        if (this._source) this._fadeTo(this._getTargetGain());
    }

    private _getTargetGain(): number {
        return this._sound.volume * this._volume;
    }

    private _fadeTo(value: number): void {
        const now = this._context.currentTime;
        this._gain.gain.cancelScheduledValues(now);
        this._gain.gain.setTargetAtTime(value, now, AudioEmitter._FADE_TIME);
    }

    private readonly _disconnect = (): void => {
        this._spatialNodes.panner.disconnect();
    };

    public dispose(): void {
        const source = this._source;
        this.stop();
        this._spatial.unregister(this._spatialNodes);
        if (source) source.onended = this._disconnect;
        else this._disconnect();
    }

    public get isPlaying(): boolean {
        return this._source !== null;
    }
}

import type { SoundId } from '@/constants/SoundId';
import SoundRegistry from '@/registries/SoundRegistry';

export type AudioGetBuffer = (id: SoundId) => AudioBuffer;

export default class AudioLoop {
    private static readonly _DEFAULT_GAIN_TIME_CONSTANT: number = 0.06;
    private static readonly _RATE_TIME_CONSTANT: number = 0.12;
    private static readonly _GAIN_EPSILON: number = 0.002;
    private static readonly _RATE_EPSILON: number = 0.002;

    private readonly _context: AudioContext;
    private readonly _soundId: SoundId;
    private readonly _getBuffer: AudioGetBuffer;
    private readonly _volume: number;
    private readonly _gainTimeConstant: number;
    private readonly _gain: GainNode;
    private _source: AudioBufferSourceNode | null = null;
    private _appliedGain = 0;
    private _appliedRate = 1;

    constructor(
        context: AudioContext,
        output: AudioNode,
        soundId: SoundId,
        getBuffer: AudioGetBuffer,
        gainTimeConstant = AudioLoop._DEFAULT_GAIN_TIME_CONSTANT
    ) {
        this._context = context;
        this._soundId = soundId;
        this._getBuffer = getBuffer;
        this._volume = SoundRegistry.get(soundId).volume;
        this._gainTimeConstant = gainTimeConstant;
        this._gain = this._generateGain(output);
    }

    private _generateGain(output: AudioNode): GainNode {
        const gain = this._context.createGain();
        gain.gain.value = 0;
        gain.connect(output);
        return gain;
    }

    public update(gain: number, rate: number): void {
        if (this._context.state !== 'running') return;
        if (!this._source) this._start();
        const now = this._context.currentTime;
        const targetGain = this._volume * gain;
        if (Math.abs(targetGain - this._appliedGain) > AudioLoop._GAIN_EPSILON) {
            this._gain.gain.cancelScheduledValues(now);
            this._gain.gain.setTargetAtTime(targetGain, now, this._gainTimeConstant);
            this._appliedGain = targetGain;
        }
        if (this._source && Math.abs(rate - this._appliedRate) > AudioLoop._RATE_EPSILON) {
            this._source.playbackRate.cancelScheduledValues(now);
            this._source.playbackRate.setTargetAtTime(rate, now, AudioLoop._RATE_TIME_CONSTANT);
            this._appliedRate = rate;
        }
    }

    private _start(): void {
        const source = this._context.createBufferSource();
        source.buffer = this._getBuffer(this._soundId);
        source.loop = true;
        source.connect(this._gain);
        source.start(0, Math.random() * source.buffer.duration);
        this._source = source;
        this._appliedRate = 1;
    }
}

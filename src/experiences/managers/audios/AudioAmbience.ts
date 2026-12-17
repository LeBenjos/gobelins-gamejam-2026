import type { AmbienceBedId } from '@/constants/AmbienceBedId';
import type { AmbienceScatterId } from '@/constants/AmbienceScatterId';
import type { SoundId } from '@/constants/SoundId';
import AmbienceRegistry, { type AmbienceBedData, type AmbienceScatterData } from '@/registries/AmbienceRegistry';
import SoundRegistry from '@/registries/SoundRegistry';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';
import type { AudioGetBuffer } from './AudioLoop';
import AudioVariants from './AudioVariants';
import type { VoiceOptions } from './AudioVoices';

export type AmbiencePlaySound = (id: SoundId, options: Readonly<VoiceOptions>) => void;

interface AmbienceBed {
    readonly data: Readonly<AmbienceBedData>;
    readonly gain: GainNode;
    readonly panner: StereoPannerNode;
    readonly volume: number;
    readonly panPhase: number;
    source: AudioBufferSourceNode | null;
    level: number;
    appliedTarget: number;
}

interface AmbienceScatter {
    readonly data: Readonly<AmbienceScatterData>;
    readonly variants: AudioVariants;
    timer: number;
}

export default class AudioAmbience {
    private static readonly _LEVEL_SMOOTHING_TIME: number = 0.4;
    private static readonly _TARGET_EPSILON: number = 0.005;

    private readonly _context: AudioContext;
    private readonly _getBuffer: AudioGetBuffer;
    private readonly _playSound: AmbiencePlaySound;
    private readonly _beds: ReadonlyMap<AmbienceBedId, AmbienceBed>;
    private readonly _scatters: ReadonlyMap<AmbienceScatterId, AmbienceScatter>;
    private readonly _voiceOptions: VoiceOptions = { volume: 1, pan: 0, rate: 1, cutoff: 0, delay: 0 };
    private _areBedsStarted = false;
    private _areScattersActive = false;
    private _time = 0;

    constructor(context: AudioContext, output: AudioNode, getBuffer: AudioGetBuffer, playSound: AmbiencePlaySound) {
        this._context = context;
        this._getBuffer = getBuffer;
        this._playSound = playSound;
        this._beds = this._generateBeds(output);
        this._scatters = this._generateScatters();
    }

    private _generateBeds(output: AudioNode): ReadonlyMap<AmbienceBedId, AmbienceBed> {
        const beds = new Map<AmbienceBedId, AmbienceBed>();
        for (const [id, data] of AmbienceRegistry.beds) beds.set(id, this._generateBed(output, data));
        return beds;
    }

    private _generateBed(output: AudioNode, data: Readonly<AmbienceBedData>): AmbienceBed {
        const gain = this._context.createGain();
        const panner = this._context.createStereoPanner();
        gain.gain.value = 0;
        gain.connect(panner);
        panner.connect(output);
        return {
            data,
            gain,
            panner,
            volume: SoundRegistry.get(data.soundId).volume,
            panPhase: Math.random() * Math.PI * 2,
            source: null,
            level: 0,
            appliedTarget: 0,
        };
    }

    private _generateScatters(): ReadonlyMap<AmbienceScatterId, AmbienceScatter> {
        const scatters = new Map<AmbienceScatterId, AmbienceScatter>();
        for (const [id, data] of AmbienceRegistry.scatters) {
            scatters.set(id, { data, variants: new AudioVariants(data.soundIds), timer: data.firstDelay });
        }
        return scatters;
    }

    private static _GetRandomInterval(data: Readonly<AmbienceScatterData>): number {
        return MathUtils.lerp(data.minInterval, data.maxInterval, Math.random());
    }

    public setBedLevel(id: AmbienceBedId, level: number): void {
        const bed = this._beds.get(id);
        if (!bed) throw new Error(`[AudioAmbience]: Bed '${id}' not found`);
        bed.level = Math.max(level, 0);
    }

    public update(dt: number, areScattersActive: boolean): void {
        if (this._context.state !== 'running') return;
        if (!this._areBedsStarted) this._startBeds();
        if (areScattersActive && !this._areScattersActive) this._resetScatters();
        this._areScattersActive = areScattersActive;
        this._time += dt;
        this._updateBeds();
        if (areScattersActive) this._updateScatters(dt);
    }

    private _startBeds(): void {
        for (const bed of this._beds.values()) {
            const source = this._context.createBufferSource();
            source.buffer = this._getBuffer(bed.data.soundId);
            source.loop = true;
            source.connect(bed.gain);
            source.start(0, Math.random() * source.buffer.duration);
            bed.source = source;
        }
        this._areBedsStarted = true;
    }

    private _resetScatters(): void {
        for (const scatter of this._scatters.values()) scatter.timer = scatter.data.firstDelay;
    }

    private _updateBeds(): void {
        for (const bed of this._beds.values()) {
            const target = bed.level * bed.volume;
            if (Math.abs(target - bed.appliedTarget) > AudioAmbience._TARGET_EPSILON) {
                const now = this._context.currentTime;
                bed.gain.gain.cancelScheduledValues(now);
                bed.gain.gain.setTargetAtTime(target, now, AudioAmbience._LEVEL_SMOOTHING_TIME);
                bed.appliedTarget = target;
            }
            const panAngle = this._time * bed.data.panDriftSpeed * Math.PI * 2 + bed.panPhase;
            bed.panner.pan.value = bed.data.panDrift * Math.sin(panAngle);
        }
    }

    private _updateScatters(dt: number): void {
        for (const scatter of this._scatters.values()) {
            scatter.timer -= dt;
            if (scatter.timer > 0) continue;
            this._playScatter(scatter);
            scatter.timer = AudioAmbience._GetRandomInterval(scatter.data);
        }
    }

    private _playScatter(scatter: AmbienceScatter): void {
        const { minVolume, maxVolume, panRange, minRate, maxRate, cutoff } = scatter.data;
        const options = this._voiceOptions;
        options.volume = MathUtils.lerp(minVolume, maxVolume, Math.random());
        options.pan = (Math.random() * 2 - 1) * panRange;
        options.rate = MathUtils.lerp(minRate, maxRate, Math.random());
        options.cutoff = cutoff;
        this._playSound(scatter.variants.next(), options);
    }

    private _triggerScatter(id: AmbienceScatterId): void {
        const scatter = this._scatters.get(id);
        if (scatter) this._playScatter(scatter);
    }

    public setupDebug(folder: FolderApi): void {
        const ambienceFolder = folder.addFolder({ title: 'Ambience', expanded: false });
        ambienceFolder.addBinding(this, 'areScattersActive', { readonly: true });
        for (const id of this._scatters.keys()) {
            ambienceFolder.addButton({ title: `trigger ${id}` }).on('click', () => this._triggerScatter(id));
        }
    }

    public get areScattersActive(): boolean {
        return this._areScattersActive;
    }
}

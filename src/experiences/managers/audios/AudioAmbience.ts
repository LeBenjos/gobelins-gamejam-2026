import type { AmbienceBedId } from '@/constants/AmbienceBedId';
import type { AmbienceScatterId } from '@/constants/AmbienceScatterId';
import type { SoundId } from '@/constants/SoundId';
import AmbienceRegistry, { type AmbienceBedData, type AmbienceScatterData } from '@/registries/AmbienceRegistry';
import SoundRegistry from '@/registries/SoundRegistry';
import type { FolderApi } from 'tweakpane';

export type AmbiencePlaySound = (id: SoundId, volumeScale: number, pan: number) => void;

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
    timer: number;
    lastIndex: number;
}

export default class AudioAmbience {
    private static readonly _LEVEL_SMOOTHING_TIME: number = 0.4;
    private static readonly _TARGET_EPSILON: number = 0.005;

    private readonly _context: AudioContext;
    private readonly _getBuffer: (id: SoundId) => AudioBuffer;
    private readonly _playSound: AmbiencePlaySound;
    private readonly _beds: ReadonlyMap<AmbienceBedId, AmbienceBed>;
    private readonly _scatters: ReadonlyMap<AmbienceScatterId, AmbienceScatter>;
    private _areBedsStarted = false;
    private _isActive = false;
    private _time = 0;

    constructor(
        context: AudioContext,
        output: AudioNode,
        getBuffer: (id: SoundId) => AudioBuffer,
        playSound: AmbiencePlaySound
    ) {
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
            scatters.set(id, { data, timer: AudioAmbience._GetRandomInterval(data), lastIndex: -1 });
        }
        return scatters;
    }

    private static _GetRandomInterval(data: Readonly<AmbienceScatterData>): number {
        return data.minInterval + Math.random() * (data.maxInterval - data.minInterval);
    }

    public setBedLevel(id: AmbienceBedId, level: number): void {
        const bed = this._beds.get(id);
        if (!bed) throw new Error(`[AudioAmbience]: Bed '${id}' not found`);
        bed.level = Math.min(Math.max(level, 0), 1);
    }

    public update(dt: number, isActive: boolean): void {
        this._isActive = isActive;
        if (this._context.state !== 'running') return;
        if (!this._areBedsStarted) this._startBeds();
        this._time += dt;
        this._updateBeds();
        if (isActive) this._updateScatters(dt);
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

    private _updateBeds(): void {
        for (const bed of this._beds.values()) {
            const target = this._isActive ? bed.level * bed.volume : 0;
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
        const { soundIds, minVolume, maxVolume, panRange } = scatter.data;
        const index = this._pickIndex(soundIds.length, scatter.lastIndex);
        const soundId = soundIds[index];
        if (!soundId) return;
        scatter.lastIndex = index;
        const volumeScale = minVolume + Math.random() * (maxVolume - minVolume);
        const pan = (Math.random() * 2 - 1) * panRange;
        this._playSound(soundId, volumeScale, pan);
    }

    private _pickIndex(count: number, lastIndex: number): number {
        if (count <= 1) return 0;
        const index = Math.floor(Math.random() * (count - 1));
        return index >= lastIndex && lastIndex >= 0 ? index + 1 : index;
    }

    private _triggerScatter(id: AmbienceScatterId): void {
        const scatter = this._scatters.get(id);
        if (scatter) scatter.timer = 0;
    }

    public setupDebug(folder: FolderApi): void {
        const ambienceFolder = folder.addFolder({ title: 'Ambience', expanded: true });
        ambienceFolder.addBinding(this, 'isActive', { readonly: true });
        for (const id of this._scatters.keys()) {
            ambienceFolder.addButton({ title: `trigger ${id}` }).on('click', () => this._triggerScatter(id));
        }
    }

    public get isActive(): boolean {
        return this._isActive;
    }
}

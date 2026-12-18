import { AudioBusId } from '@/constants/AudioBusId';
import { AudioSnapshotId } from '@/constants/AudioSnapshotId';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

interface AudioMixerParams {
    isMuted: boolean;
    masterVolume: number;
    musicVolume: number;
    ambienceVolume: number;
    sfxVolume: number;
    uiVolume: number;
    duckAttack: number;
    duckRelease: number;
}

interface AudioSnapshotData {
    cutoff: number;
    musicGain: number;
    ambienceGain: number;
    sfxGain: number;
    uiGain: number;
    fadeDuration: number;
}

interface MixerBus {
    readonly input: GainNode;
    readonly snapshot: GainNode;
    readonly duck: GainNode;
}

export default class AudioMixer {
    private static readonly _VOLUME_SMOOTHING_TIME: number = 0.02;
    private static readonly _FADE_TIME_CONSTANT_RATIO: number = 1 / 3;
    private static readonly _MIN_FADE_TIME_CONSTANT: number = 0.001;
    private static readonly _DUCKED_BUS_IDS: readonly AudioBusId[] = [AudioBusId.MUSIC, AudioBusId.AMBIENCE];
    private static readonly _DEFAULT_PARAMS: AudioMixerParams = {
        isMuted: false,
        masterVolume: 0.7,
        musicVolume: 0.6,
        ambienceVolume: 1,
        sfxVolume: 1,
        uiVolume: 1,
        duckAttack: 0.05,
        duckRelease: 0.8,
    };
    private static readonly _DEFAULT_SNAPSHOTS: Readonly<Record<AudioSnapshotId, Readonly<AudioSnapshotData>>> = {
        [AudioSnapshotId.DEFAULT]: {
            cutoff: 20000,
            musicGain: 1,
            ambienceGain: 1,
            sfxGain: 1,
            uiGain: 1,
            fadeDuration: 0.8,
        },
        [AudioSnapshotId.LAMP_OFF]: {
            cutoff: 1200,
            musicGain: 0.7,
            ambienceGain: 1,
            sfxGain: 1,
            uiGain: 1,
            fadeDuration: 0.3,
        },
        [AudioSnapshotId.GAME_OVER]: {
            cutoff: 1200,
            musicGain: 0.5,
            ambienceGain: 1,
            sfxGain: 1,
            uiGain: 1,
            fadeDuration: 3,
        },
        [AudioSnapshotId.CUTSCENE]: {
            cutoff: 350,
            musicGain: 0.15,
            ambienceGain: 0.25,
            sfxGain: 0.15,
            uiGain: 1,
            fadeDuration: 1,
        },
        [AudioSnapshotId.KRAKEN_WATCH]: {
            cutoff: 20000,
            musicGain: 0.4,
            ambienceGain: 0.6,
            sfxGain: 1,
            uiGain: 1,
            fadeDuration: 2.5,
        },
    };

    private readonly _params: AudioMixerParams = { ...AudioMixer._DEFAULT_PARAMS };
    private readonly _snapshots: Record<AudioSnapshotId, AudioSnapshotData> = structuredClone(
        AudioMixer._DEFAULT_SNAPSHOTS
    );
    private readonly _context: AudioContext;
    private readonly _master: GainNode;
    private readonly _filter: BiquadFilterNode;
    private readonly _buses: ReadonlyMap<AudioBusId, MixerBus>;
    private _snapshotId: AudioSnapshotId = AudioSnapshotId.DEFAULT;

    constructor(context: AudioContext) {
        this._context = context;
        this._master = this._generateMaster();
        this._filter = this._generateFilter();
        this._buses = this._generateBuses();
        this._applyVolumes();
        this._applySnapshot();
    }

    private _generateMaster(): GainNode {
        const master = this._context.createGain();
        master.connect(this._context.destination);
        return master;
    }

    private _generateFilter(): BiquadFilterNode {
        const filter = this._context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.connect(this._master);
        return filter;
    }

    private _generateBuses(): ReadonlyMap<AudioBusId, MixerBus> {
        const buses = new Map<AudioBusId, MixerBus>();
        for (const busId of Object.values(AudioBusId)) buses.set(busId, this._generateBus());
        return buses;
    }

    private _generateBus(): MixerBus {
        const input = this._context.createGain();
        const snapshot = this._context.createGain();
        const duck = this._context.createGain();
        input.connect(snapshot);
        snapshot.connect(duck);
        duck.connect(this._filter);
        return { input, snapshot, duck };
    }

    public getBus(busId: AudioBusId): GainNode {
        return this._getMixerBus(busId).input;
    }

    private _getMixerBus(busId: AudioBusId): MixerBus {
        const bus = this._buses.get(busId);
        if (!bus) throw new Error(`[AudioMixer]: Bus '${busId}' not found`);
        return bus;
    }

    public setSnapshot(snapshotId: AudioSnapshotId): void {
        if (snapshotId === this._snapshotId) return;
        this._snapshotId = snapshotId;
        this._applySnapshot();
    }

    public duck(amount: number, holdDuration: number): void {
        const target = 1 - MathUtils.clamp(amount, 0, 1);
        const now = this._context.currentTime;
        const attackEnd = now + this._params.duckAttack;
        const holdEnd = attackEnd + holdDuration;
        for (const busId of AudioMixer._DUCKED_BUS_IDS) {
            const gain = this._getMixerBus(busId).duck.gain;
            gain.cancelScheduledValues(now);
            gain.setValueAtTime(gain.value, now);
            gain.linearRampToValueAtTime(target, attackEnd);
            gain.setValueAtTime(target, holdEnd);
            gain.linearRampToValueAtTime(1, holdEnd + this._params.duckRelease);
        }
    }

    private _applyVolumes(): void {
        this._setTarget(this._master.gain, this._params.isMuted ? 0 : this._params.masterVolume);
        for (const [busId, bus] of this._buses) this._setTarget(bus.input.gain, this._getBusVolume(busId));
    }

    private _applySnapshot(): void {
        const snapshot = this._snapshots[this._snapshotId];
        const timeConstant = Math.max(
            snapshot.fadeDuration * AudioMixer._FADE_TIME_CONSTANT_RATIO,
            AudioMixer._MIN_FADE_TIME_CONSTANT
        );
        this._setTarget(this._filter.frequency, snapshot.cutoff, timeConstant);
        for (const [busId, bus] of this._buses) {
            this._setTarget(bus.snapshot.gain, this._getSnapshotGain(snapshot, busId), timeConstant);
        }
    }

    private _getBusVolume(busId: AudioBusId): number {
        switch (busId) {
            case AudioBusId.MUSIC:
                return this._params.musicVolume;
            case AudioBusId.AMBIENCE:
                return this._params.ambienceVolume;
            case AudioBusId.SFX:
                return this._params.sfxVolume;
            case AudioBusId.UI:
                return this._params.uiVolume;
            default: {
                const unhandledBusId: never = busId;
                throw new Error(`[AudioMixer]: Unhandled bus '${String(unhandledBusId)}'`);
            }
        }
    }

    private _getSnapshotGain(snapshot: Readonly<AudioSnapshotData>, busId: AudioBusId): number {
        switch (busId) {
            case AudioBusId.MUSIC:
                return snapshot.musicGain;
            case AudioBusId.AMBIENCE:
                return snapshot.ambienceGain;
            case AudioBusId.SFX:
                return snapshot.sfxGain;
            case AudioBusId.UI:
                return snapshot.uiGain;
            default: {
                const unhandledBusId: never = busId;
                throw new Error(`[AudioMixer]: Unhandled bus '${String(unhandledBusId)}'`);
            }
        }
    }

    private _setTarget(param: AudioParam, value: number, timeConstant = AudioMixer._VOLUME_SMOOTHING_TIME): void {
        const time = this._context.currentTime;
        param.cancelScheduledValues(time);
        param.setTargetAtTime(value, time, timeConstant);
    }

    private readonly _onParamChange = (): void => {
        this._applyVolumes();
    };

    private readonly _onSnapshotChange = (): void => {
        this._applySnapshot();
    };

    public setupDebug(folder: FolderApi): void {
        const mixerFolder = folder.addFolder({ title: 'Mixer', expanded: true });
        mixerFolder.addBinding(this._params, 'isMuted').on('change', this._onParamChange);
        mixerFolder
            .addBinding(this._params, 'masterVolume', { min: 0, max: 1, step: 0.01 })
            .on('change', this._onParamChange);
        mixerFolder
            .addBinding(this._params, 'musicVolume', { min: 0, max: 1, step: 0.01 })
            .on('change', this._onParamChange);
        mixerFolder
            .addBinding(this._params, 'ambienceVolume', { min: 0, max: 1, step: 0.01 })
            .on('change', this._onParamChange);
        mixerFolder
            .addBinding(this._params, 'sfxVolume', { min: 0, max: 1, step: 0.01 })
            .on('change', this._onParamChange);
        mixerFolder
            .addBinding(this._params, 'uiVolume', { min: 0, max: 1, step: 0.01 })
            .on('change', this._onParamChange);
        mixerFolder.addBinding(this._params, 'duckAttack', { min: 0, max: 1, step: 0.01 });
        mixerFolder.addBinding(this._params, 'duckRelease', { min: 0, max: 5, step: 0.05 });
        this._setupSnapshotsDebug(mixerFolder);
    }

    private _setupSnapshotsDebug(folder: FolderApi): void {
        const snapshotsFolder = folder.addFolder({ title: 'Snapshots', expanded: false });
        snapshotsFolder.addBinding(this, 'snapshotId', { readonly: true });
        for (const snapshotId of Object.values(AudioSnapshotId)) {
            const snapshot = this._snapshots[snapshotId];
            const snapshotFolder = snapshotsFolder.addFolder({ title: snapshotId, expanded: false });
            snapshotFolder
                .addBinding(snapshot, 'cutoff', { min: 100, max: 20000, step: 10 })
                .on('change', this._onSnapshotChange);
            snapshotFolder
                .addBinding(snapshot, 'musicGain', { min: 0, max: 1, step: 0.01 })
                .on('change', this._onSnapshotChange);
            snapshotFolder
                .addBinding(snapshot, 'ambienceGain', { min: 0, max: 1, step: 0.01 })
                .on('change', this._onSnapshotChange);
            snapshotFolder
                .addBinding(snapshot, 'sfxGain', { min: 0, max: 1, step: 0.01 })
                .on('change', this._onSnapshotChange);
            snapshotFolder
                .addBinding(snapshot, 'uiGain', { min: 0, max: 1, step: 0.01 })
                .on('change', this._onSnapshotChange);
            snapshotFolder
                .addBinding(snapshot, 'fadeDuration', { min: 0, max: 5, step: 0.05 })
                .on('change', this._onSnapshotChange);
        }
    }

    public get snapshotId(): AudioSnapshotId {
        return this._snapshotId;
    }
}

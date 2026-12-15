import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import type { SoundId } from '@/constants/SoundId';
import AudioManager from '@/managers/AudioManager';
import type AudioEmitter from '@/managers/audios/AudioEmitter';
import { Vector3, type Object3D } from 'three';
import type { FolderApi } from 'tweakpane';

interface SpatialSoundParams {
    volume: number;
}

export default class SpatialSoundThreeBehavior extends ThreeBehaviorBase {
    private static readonly _DEFAULT_PARAMS: SpatialSoundParams = {
        volume: 1,
    };

    private readonly _params: SpatialSoundParams = { ...SpatialSoundThreeBehavior._DEFAULT_PARAMS };
    private readonly _soundId: SoundId;
    private readonly _position = new Vector3();
    private _emitter: AudioEmitter | null = null;

    constructor(target: Object3D, soundId: SoundId) {
        super(target);
        this._soundId = soundId;
    }

    public override init(): void {
        this.reset();
        super.init();
        this._emitter = AudioManager.createEmitter(this._soundId);
        this._emitter.setVolume(this._params.volume);
        this._updatePosition(this._emitter);
        this._emitter.start();
    }

    public override reset(): void {
        super.reset();
        if (!this._emitter) return;
        this._emitter.dispose();
        this._emitter = null;
    }

    private _updatePosition(emitter: AudioEmitter): void {
        this._target.getWorldPosition(this._position);
        emitter.setPosition(this._position.x, this._position.y, this._position.z);
    }

    public override update(): void {
        if (!this._emitter) return;
        this._emitter.setVolume(this._params.volume);
        this._updatePosition(this._emitter);
    }

    public override setupDebug(folder: FolderApi): void {
        const soundFolder = folder.addFolder({ title: `Spatial Sound ${this._soundId}`, expanded: false });
        soundFolder.addBinding(this._params, 'volume', { min: 0, max: 2, step: 0.01 });
    }
}

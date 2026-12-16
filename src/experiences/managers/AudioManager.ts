import { AmbienceBedId } from '@/constants/AmbienceBedId';
import { AudioBusId } from '@/constants/AudioBusId';
import { AudioSnapshotId } from '@/constants/AudioSnapshotId';
import { GameState } from '@/constants/GameState';
import { MusicId } from '@/constants/MusicId';
import type { MusicLayerId } from '@/constants/MusicLayerId';
import { SoundId } from '@/constants/SoundId';
import AxisManager from '@/managers/AxisManager';
import DebugManager from '@/managers/DebugManager';
import DomKeyboardManager from '@/managers/doms/DomKeyboardManager';
import DomPointerManager from '@/managers/doms/DomPointerManager';
import GameManager from '@/managers/GameManager';
import TickerManager from '@/managers/TickerManager';
import BoatModel from '@/models/BoatModel';
import GameModel from '@/models/GameModel';
import HullModel from '@/models/HullModel';
import LampModel from '@/models/LampModel';
import LevelModel from '@/models/LevelModel';
import LighthouseModel from '@/models/LighthouseModel';
import MusicRegistry from '@/registries/MusicRegistry';
import SoundRegistry from '@/registries/SoundRegistry';
import { Action } from '@benjos/cookware';
import { MathUtils, Vector3, type Object3D } from 'three';
import type { FolderApi } from 'tweakpane';
import AudioAmbience from './audios/AudioAmbience';
import AudioEmitter from './audios/AudioEmitter';
import AudioMixer from './audios/AudioMixer';
import AudioMusic from './audios/AudioMusic';
import AudioSpatial from './audios/AudioSpatial';
import AudioVoices from './audios/AudioVoices';

type AudioId = SoundId | MusicId | MusicLayerId;

interface SoundToLoad {
    id: AudioId;
    path: string;
    progress: number;
    isStarted: boolean;
}

const AudioDebugMusic = {
    AUTO: 'AUTO',
    NONE: 'NONE',
    ...MusicId,
} as const;

type AudioDebugMusic = (typeof AudioDebugMusic)[keyof typeof AudioDebugMusic];

const AudioDebugSnapshot = {
    AUTO: 'AUTO',
    ...AudioSnapshotId,
} as const;

type AudioDebugSnapshot = (typeof AudioDebugSnapshot)[keyof typeof AudioDebugSnapshot];

interface AudioDebugParams {
    soundId: SoundId;
    music: AudioDebugMusic;
    snapshot: AudioDebugSnapshot;
    isIntensityForced: boolean;
    forcedIntensity: number;
}

interface AudioManagerParams {
    progressWeight: number;
    damageWeight: number;
    darknessWeight: number;
}

class AudioManager {
    private static readonly _DEBUG_TITLE: string = 'Audio';
    private static readonly _FETCHED_PROGRESS: number = 0.5;
    private static readonly _DEBUG_SPATIAL_SIDE_DISTANCE: number = 15;
    private static readonly _DEBUG_SPATIAL_FORWARD_DISTANCE: number = 5;
    private static readonly _GAME_STATE_MUSIC: Readonly<Record<GameState, MusicId | null>> = {
        [GameState.MENU]: null,
        [GameState.CALIBRATION]: null,
        [GameState.TUTORIAL]: null,
        [GameState.READY]: null,
        [GameState.INTRO]: null,
        [GameState.SAILING]: MusicId.MUSIC_TEMPLATE_SAILING,
        [GameState.REPAIR]: MusicId.MUSIC_TEMPLATE_REPAIR,
        [GameState.OUTRO]: null,
        [GameState.GAME_OVER]: null,
    };
    private static readonly _DEFAULT_PARAMS: AudioManagerParams = {
        progressWeight: 0.7,
        damageWeight: 1,
        darknessWeight: 0.6,
    };

    private readonly _params: AudioManagerParams = { ...AudioManager._DEFAULT_PARAMS };
    private readonly _buffers = new Map<AudioId, AudioBuffer>();
    private readonly _soundsToLoad: SoundToLoad[] = [];
    private readonly _debugParams: AudioDebugParams = {
        soundId: SoundId.TEMPLATE,
        music: AudioDebugMusic.AUTO,
        snapshot: AudioDebugSnapshot.AUTO,
        isIntensityForced: false,
        forcedIntensity: 0,
    };
    private _expectedSoundCount = 0;
    private _intensity = 0;
    declare private _context: AudioContext;
    declare private _mixer: AudioMixer;
    declare private _spatial: AudioSpatial;
    declare private _voices: AudioVoices;
    declare private _music: AudioMusic;
    declare private _ambience: AudioAmbience;

    public readonly onLoad = new Action();
    public readonly onProgress = new Action();
    public readonly onError = new Action<[Error]>();

    public init(): void {
        this._context = this._generateContext();
        this._mixer = this._generateMixer();
        this._spatial = this._generateSpatial();
        this._voices = this._generateVoices();
        this._music = this._generateMusic();
        this._ambience = this._generateAmbience();
        this._declareSounds();
        this._addCallbacks();
        TickerManager.add(this._update);
        if (DebugManager.isActive) this._setupDebug();
    }

    private _generateContext(): AudioContext {
        return new AudioContext();
    }

    private _generateMixer(): AudioMixer {
        return new AudioMixer(this._context);
    }

    private _generateSpatial(): AudioSpatial {
        return new AudioSpatial(this._context);
    }

    private _generateVoices(): AudioVoices {
        return new AudioVoices(this._context, this._spatial);
    }

    private _generateMusic(): AudioMusic {
        return new AudioMusic(this._context, this._mixer.getBus(AudioBusId.MUSIC), this._getMusicBuffer);
    }

    private _generateAmbience(): AudioAmbience {
        return new AudioAmbience(
            this._context,
            this._mixer.getBus(AudioBusId.AMBIENCE),
            this._getSoundBuffer,
            this._playSound
        );
    }

    private _declareSounds(): void {
        for (const [id, sound] of SoundRegistry.sounds) this._declareSound(id, sound.path);
        for (const [id, music] of MusicRegistry.musics) {
            this._declareSound(id, music.path);
            for (const layer of music.layers) this._declareSound(layer.id, layer.path);
        }
    }

    private _declareSound(id: AudioId, path: string): void {
        this._soundsToLoad.push({ id, path, progress: 0, isStarted: false });
        this._expectedSoundCount++;
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        DomKeyboardManager.onKeyDown.add(this._onUserInput);
        DomPointerManager.onPointerDown.add(this._onUserInput);
        AxisManager.onButtonDown.add(this._onUserInput);
    }

    private _removeCallbacks(): void {
        DomKeyboardManager.onKeyDown.remove(this._onUserInput);
        DomPointerManager.onPointerDown.remove(this._onUserInput);
        AxisManager.onButtonDown.remove(this._onUserInput);
    }

    private readonly _onUserInput = (): void => {
        if (this._context.state !== 'suspended') return;
        void this._context.resume();
    };

    public beginLoad(): void {
        for (const sound of this._soundsToLoad) {
            if (sound.isStarted) continue;
            sound.isStarted = true;
            void this._loadSound(sound);
        }
    }

    public finishLoad(): void {
        this._soundsToLoad.length = 0;
    }

    private async _loadSound(sound: SoundToLoad): Promise<void> {
        try {
            const response = await fetch(sound.path);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.arrayBuffer();
            sound.progress = AudioManager._FETCHED_PROGRESS;
            this.onProgress.execute();
            const buffer = await this._context.decodeAudioData(data);
            sound.progress = 1;
            this._buffers.set(sound.id, buffer);
            this.onLoad.execute();
        } catch (error) {
            this.onError.execute(
                new Error(`[AudioManager]: Failed to load sound '${sound.id}' from path '${sound.path}'`, {
                    cause: error,
                })
            );
        }
    }

    public play(id: SoundId): void {
        this._playSound(id, 1, 0);
    }

    public playAt(id: SoundId, x: number, y: number, z: number): void {
        const buffer = this._getBuffer(id);
        if (this._context.state !== 'running') return;
        const sound = SoundRegistry.get(id);
        this._voices.playAt(buffer, this._mixer.getBus(sound.busId), sound, x, y, z);
        this._duckFor(sound.duckAmount, buffer);
    }

    public createEmitter(id: SoundId): AudioEmitter {
        const sound = SoundRegistry.get(id);
        return new AudioEmitter(
            this._context,
            this._spatial,
            this._mixer.getBus(sound.busId),
            this._getBuffer(id),
            sound
        );
    }

    public setListener(target: Object3D | null): void {
        this._spatial.setListener(target);
    }

    private readonly _playSound = (id: SoundId, volumeScale: number, pan: number): void => {
        const buffer = this._getBuffer(id);
        if (this._context.state !== 'running') return;
        const sound = SoundRegistry.get(id);
        this._voices.play(buffer, this._mixer.getBus(sound.busId), sound, volumeScale, pan);
        this._duckFor(sound.duckAmount, buffer);
    };

    private _getBuffer(id: AudioId): AudioBuffer {
        const buffer = this._buffers.get(id);
        if (!buffer) throw new Error(`[AudioManager]: Sound '${id}' is not loaded`);
        return buffer;
    }

    private readonly _getSoundBuffer = (id: SoundId): AudioBuffer => {
        return this._getBuffer(id);
    };

    private _duckFor(duckAmount: number, buffer: AudioBuffer): void {
        if (duckAmount <= 0) return;
        this._mixer.duck(duckAmount, buffer.duration);
    }

    private readonly _getMusicBuffer = (id: MusicId | MusicLayerId): AudioBuffer => {
        return this._getBuffer(id);
    };

    private _getMusicId(): MusicId | null {
        const debugMusic = this._debugParams.music;
        if (debugMusic === AudioDebugMusic.NONE) return null;
        if (debugMusic !== AudioDebugMusic.AUTO) return debugMusic;
        if (!GameManager.isRunning) return null;
        return AudioManager._GAME_STATE_MUSIC[GameModel.state];
    }

    private _getIntensity(): number {
        if (this._debugParams.isIntensityForced) return this._debugParams.forcedIntensity;
        if (!GameManager.isRunning) return 0;
        const { progressWeight, damageWeight, darknessWeight } = this._params;
        const progress = this._getProgress() * progressWeight;
        const damage = (HullModel.maxPoints > 0 ? 1 - HullModel.points / HullModel.maxPoints : 0) * damageWeight;
        const darkness = (1 - LampModel.power) * darknessWeight;
        return MathUtils.clamp(Math.max(progress, damage, darkness), 0, 1);
    }

    private _getProgress(): number {
        const startDistance = Math.hypot(LevelModel.startX - LighthouseModel.x, LevelModel.startZ - LighthouseModel.z);
        if (startDistance <= 0) return 0;
        const distance = Math.hypot(BoatModel.x - LighthouseModel.x, BoatModel.z - LighthouseModel.z);
        return MathUtils.clamp(1 - distance / startDistance, 0, 1);
    }

    private _getSnapshotId(): AudioSnapshotId {
        const debugSnapshot = this._debugParams.snapshot;
        if (debugSnapshot !== AudioDebugSnapshot.AUTO) return debugSnapshot;
        if (!GameManager.isRunning) return AudioSnapshotId.DEFAULT;
        if (GameModel.state === GameState.GAME_OVER) return AudioSnapshotId.GAME_OVER;
        if (GameModel.state === GameState.SAILING && LampModel.charge <= 0) return AudioSnapshotId.LAMP_OFF;
        return AudioSnapshotId.DEFAULT;
    }

    private _updateAmbience(dt: number): void {
        const speedLevel = BoatModel.maxSpeed > 0 ? BoatModel.speed / BoatModel.maxSpeed : 0;
        this._ambience.setBedLevel(AmbienceBedId.SEA, 1);
        this._ambience.setBedLevel(AmbienceBedId.WIND, 1);
        this._ambience.setBedLevel(AmbienceBedId.WATER_RUSH, speedLevel);
        this._ambience.update(dt, GameManager.isRunning);
    }

    private readonly _update = (dt: number): void => {
        this._spatial.update();
        if (!this.isLoaded) return;
        this._intensity = this._getIntensity();
        this._mixer.setSnapshot(this._getSnapshotId());
        this._music.update(this._getMusicId(), this._intensity);
        this._updateAmbience(dt);
    };

    public stopAll(): void {
        this._voices.stopAll();
    }

    private _playDebugAround(side: number): void {
        const point = this._spatial.getPointAroundListener(
            new Vector3(),
            side * AudioManager._DEBUG_SPATIAL_SIDE_DISTANCE,
            AudioManager._DEBUG_SPATIAL_FORWARD_DISTANCE
        );
        this.playAt(this._debugParams.soundId, point.x, point.y, point.z);
    }

    private _setupDebug(): void {
        const debugFolder = DebugManager.addFolder(AudioManager._DEBUG_TITLE);
        debugFolder.addBinding(this, 'contextState', { readonly: true });
        debugFolder.addBinding(this._debugParams, 'soundId', { options: SoundId });
        debugFolder.addButton({ title: 'play' }).on('click', () => this.play(this._debugParams.soundId));
        debugFolder.addButton({ title: 'playLeft' }).on('click', () => this._playDebugAround(-1));
        debugFolder.addButton({ title: 'playRight' }).on('click', () => this._playDebugAround(1));
        debugFolder.addBinding(this._debugParams, 'music', { options: AudioDebugMusic });
        debugFolder.addBinding(this._debugParams, 'snapshot', { options: AudioDebugSnapshot });
        this._setupIntensityDebug(debugFolder);
        this._mixer.setupDebug(debugFolder);
        this._spatial.setupDebug(debugFolder);
        this._music.setupDebug(debugFolder);
        this._ambience.setupDebug(debugFolder);
        this._voices.setupDebug(debugFolder);
    }

    private _setupIntensityDebug(folder: FolderApi): void {
        const intensityFolder = folder.addFolder({ title: 'Intensity', expanded: false });
        intensityFolder.addBinding(this, 'intensity', { readonly: true, format: (value: number) => value.toFixed(2) });
        intensityFolder.addBinding(this._debugParams, 'isIntensityForced');
        intensityFolder.addBinding(this._debugParams, 'forcedIntensity', { min: 0, max: 1, step: 0.01 });
        intensityFolder.addBinding(this._params, 'progressWeight', { min: 0, max: 1, step: 0.01 });
        intensityFolder.addBinding(this._params, 'damageWeight', { min: 0, max: 1, step: 0.01 });
        intensityFolder.addBinding(this._params, 'darknessWeight', { min: 0, max: 1, step: 0.01 });
    }

    public get intensity(): number {
        return this._intensity;
    }

    public get contextState(): AudioContextState {
        return this._context.state;
    }

    public get isLoaded(): boolean {
        return this._buffers.size === this._expectedSoundCount;
    }

    public get progress(): number {
        if (this._soundsToLoad.length === 0) return 1;
        const progressSum = this._soundsToLoad.reduce((sum, sound) => sum + sound.progress, 0);
        return progressSum / this._soundsToLoad.length;
    }
}

export default new AudioManager();

import { AmbienceBedId } from '@/constants/AmbienceBedId';
import { AudioBusId } from '@/constants/AudioBusId';
import { AudioSnapshotId } from '@/constants/AudioSnapshotId';
import { GameState } from '@/constants/GameState';
import { KrakenPhase } from '@/constants/KrakenPhase';
import { MusicId } from '@/constants/MusicId';
import type { MusicLayerId } from '@/constants/MusicLayerId';
import { SoundId } from '@/constants/SoundId';
import AxisManager from '@/managers/AxisManager';
import DebugManager from '@/managers/DebugManager';
import DomKeyboardManager from '@/managers/doms/DomKeyboardManager';
import DomPointerManager from '@/managers/doms/DomPointerManager';
import GameManager from '@/managers/GameManager';
import GyroDynamoManager from '@/managers/GyroDynamoManager';
import TickerManager from '@/managers/TickerManager';
import BoatModel from '@/models/BoatModel';
import GameModel from '@/models/GameModel';
import HornModel from '@/models/HornModel';
import HullModel from '@/models/HullModel';
import KrakenModel from '@/models/KrakenModel';
import LampModel from '@/models/LampModel';
import LevelModel from '@/models/LevelModel';
import LighthouseModel from '@/models/LighthouseModel';
import RocksModel from '@/models/RocksModel';
import StormModel from '@/models/StormModel';
import TentaclesModel, { type Tentacle } from '@/models/TentaclesModel';
import TyphoonModel from '@/models/TyphoonModel';
import ViewpointModel from '@/models/ViewpointModel';
import MusicRegistry from '@/registries/MusicRegistry';
import SoundRegistry from '@/registries/SoundRegistry';
import { Action } from '@benjos/cookware';
import { MathUtils, Vector3, type Object3D } from 'three';
import type { FolderApi } from 'tweakpane';
import AudioAmbience from './audios/AudioAmbience';
import AudioBoat from './audios/AudioBoat';
import AudioEmitter from './audios/AudioEmitter';
import AudioHazards from './audios/AudioHazards';
import AudioKraken from './audios/AudioKraken';
import AudioLamp from './audios/AudioLamp';
import AudioMixer from './audios/AudioMixer';
import AudioMusic from './audios/AudioMusic';
import AudioSpatial from './audios/AudioSpatial';
import AudioVariants from './audios/AudioVariants';
import AudioVoices, { type VoiceOptions } from './audios/AudioVoices';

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
    menuStorm: number;
    menuLevel: number;
    finishedLevel: number;
    bedMixStart: number;
    bedMixEnd: number;
    bedMixResponse: number;
    wavesBase: number;
    wavesStorm: number;
    rainBase: number;
    rainStorm: number;
    sinkDuck: number;
    sinkDuckRecovery: number;
    sinkDelay: number;
    thunderMinDelay: number;
    thunderMaxDelay: number;
    thunderBase: number;
    thunderStorm: number;
    impactMinInterval: number;
    calibrationEngineLevel: number;
    progressWeight: number;
    damageWeight: number;
    darknessWeight: number;
}

class AudioManager {
    private static readonly _DEBUG_TITLE: string = 'Audio';
    private static readonly _FETCHED_PROGRESS: number = 0.5;
    private static readonly _MAX_CUTOFF: number = 20000;
    private static readonly _DEBUG_SPATIAL_SIDE_DISTANCE: number = 15;
    private static readonly _DEBUG_SPATIAL_FORWARD_DISTANCE: number = 5;
    private static readonly _SAILING_STATES: readonly GameState[] = [GameState.SAILING, GameState.ARRIVAL];
    private static readonly _KRAKEN_STATES: readonly GameState[] = [GameState.SAILING, GameState.GAME_OVER];
    private static readonly _GAME_STATE_MUSIC: Readonly<Record<GameState, MusicId | null>> = {
        [GameState.MENU]: MusicId.MUSIC_STRINGS,
        [GameState.CALIBRATION]: MusicId.MUSIC_SAILING,
        [GameState.TUTORIAL]: MusicId.MUSIC_STRINGS,
        [GameState.INTRO]: null,
        [GameState.SAILING]: MusicId.MUSIC_SAILING,
        [GameState.ARRIVAL]: MusicId.MUSIC_SAILING,
        [GameState.REPAIR]: MusicId.MUSIC_SAILING,
        [GameState.OUTRO]: null,
        [GameState.GAME_OVER]: null,
    };
    private static readonly _THUNDER_IDS: readonly SoundId[] = [
        SoundId.THUNDER_1,
        SoundId.THUNDER_2,
        SoundId.THUNDER_3,
        SoundId.THUNDER_4,
        SoundId.THUNDER_5,
        SoundId.THUNDER_6,
        SoundId.THUNDER_7,
    ];
    private static readonly _DEFAULT_PARAMS: AudioManagerParams = {
        menuStorm: 0.6,
        menuLevel: 0.6,
        finishedLevel: 0.5,
        bedMixStart: 0.5,
        bedMixEnd: 0.75,
        bedMixResponse: 0.8,
        wavesBase: 0.85,
        wavesStorm: 0.34,
        rainBase: 0.15,
        rainStorm: 0.31,
        sinkDuck: 0.75,
        sinkDuckRecovery: 6,
        sinkDelay: 0.08,
        thunderMinDelay: 0.3,
        thunderMaxDelay: 1.2,
        thunderBase: 0.55,
        thunderStorm: 0.45,
        impactMinInterval: 0.3,
        calibrationEngineLevel: 0.5,
        progressWeight: 0.7,
        damageWeight: 1,
        darknessWeight: 0.6,
    };

    private readonly _params: AudioManagerParams = { ...AudioManager._DEFAULT_PARAMS };
    private readonly _buffers = new Map<AudioId, AudioBuffer>();
    private readonly _soundsToLoad: SoundToLoad[] = [];
    private readonly _thunders = new AudioVariants(AudioManager._THUNDER_IDS);
    private readonly _voiceOptions: VoiceOptions = {
        volume: 1,
        pan: 0,
        rate: 1,
        cutoff: AudioManager._MAX_CUTOFF,
        delay: 0,
    };
    private readonly _debugParams: AudioDebugParams = {
        soundId: SoundId.HORN,
        music: AudioDebugMusic.AUTO,
        snapshot: AudioDebugSnapshot.AUTO,
        isIntensityForced: false,
        forcedIntensity: 0,
    };
    private _expectedSoundCount = 0;
    private _intensity = 0;
    private _bedMix = 0;
    private _sinkDuck = 0;
    private _lastImpactTime = -Infinity;
    declare private _context: AudioContext;
    declare private _mixer: AudioMixer;
    declare private _spatial: AudioSpatial;
    declare private _voices: AudioVoices;
    declare private _music: AudioMusic;
    declare private _ambience: AudioAmbience;
    declare private _boat: AudioBoat;
    declare private _lamp: AudioLamp;
    declare private _hazards: AudioHazards;
    declare private _kraken: AudioKraken;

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
        this._boat = this._generateBoat();
        this._lamp = this._generateLamp();
        this._hazards = this._generateHazards();
        this._kraken = this._generateKraken();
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
            this._mixer.getBus(SoundRegistry.get(SoundId.AMBIENCE_WAVES).busId),
            this._getSoundBuffer,
            this._playWithOptions
        );
    }

    private _generateBoat(): AudioBoat {
        return new AudioBoat(
            this._context,
            this._mixer.getBus(SoundRegistry.get(SoundId.ENGINE_IDLE).busId),
            this._getSoundBuffer,
            this._playVolume
        );
    }

    private _generateLamp(): AudioLamp {
        return new AudioLamp(
            this._context,
            this._mixer.getBus(SoundRegistry.get(SoundId.LAMP_CRANK).busId),
            this._getSoundBuffer,
            this._playVolume
        );
    }

    private _generateHazards(): AudioHazards {
        return new AudioHazards(
            this._context,
            this._mixer.getBus(SoundRegistry.get(SoundId.STORM_HEARTBEAT).busId),
            this._getSoundBuffer,
            this._createEmitter
        );
    }

    private _generateKraken(): AudioKraken {
        return new AudioKraken(
            this._context,
            this._mixer.getBus(SoundRegistry.get(SoundId.KRAKEN_PRESENCE).busId),
            this._getSoundBuffer,
            this._createEmitter,
            this._playWithOptions,
            this._playAt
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
        StormModel.onStrike.add(this._onStrike);
        HornModel.onSound.add(this._onHorn);
        RocksModel.onBoatCollide.add(this._onImpact);
        HullModel.onHit.add(this._onImpact);
        HullModel.onBreak.add(this._onHullBreak);
        LampModel.onOverload.add(this._onLampOverload);
        LampModel.onRecover.add(this._onLampRecover);
        TyphoonModel.onSwallow.add(this._onWhirlpoolSwallow);
        TentaclesModel.onSlam.add(this._onTentacleSlam);
        TentaclesModel.onWrap.add(this._onTentacleWrap);
        KrakenModel.onPhaseChange.add(this._onKrakenPhaseChange);
        KrakenModel.onEyeBeat.add(this._onKrakenBeat);
        KrakenModel.onEyeOpen.add(this._onKrakenEyeOpen);
        KrakenModel.onEyeClose.add(this._onKrakenEyeClose);
    }

    private _removeCallbacks(): void {
        DomKeyboardManager.onKeyDown.remove(this._onUserInput);
        DomPointerManager.onPointerDown.remove(this._onUserInput);
        AxisManager.onButtonDown.remove(this._onUserInput);
        StormModel.onStrike.remove(this._onStrike);
        HornModel.onSound.remove(this._onHorn);
        RocksModel.onBoatCollide.remove(this._onImpact);
        HullModel.onHit.remove(this._onImpact);
        HullModel.onBreak.remove(this._onHullBreak);
        LampModel.onOverload.remove(this._onLampOverload);
        LampModel.onRecover.remove(this._onLampRecover);
        TyphoonModel.onSwallow.remove(this._onWhirlpoolSwallow);
        TentaclesModel.onSlam.remove(this._onTentacleSlam);
        TentaclesModel.onWrap.remove(this._onTentacleWrap);
        KrakenModel.onPhaseChange.remove(this._onKrakenPhaseChange);
        KrakenModel.onEyeBeat.remove(this._onKrakenBeat);
        KrakenModel.onEyeOpen.remove(this._onKrakenEyeOpen);
        KrakenModel.onEyeClose.remove(this._onKrakenEyeClose);
    }

    private readonly _onUserInput = (): void => {
        if (this._context.state !== 'suspended') return;
        void this._context.resume();
    };

    private readonly _onStrike = (): void => {
        if (!GameManager.isRunning) return;
        const { thunderMinDelay, thunderMaxDelay, thunderBase, thunderStorm } = this._params;
        this.play(this._thunders.next(), {
            volume: thunderBase + thunderStorm * this._getStorm(),
            delay: MathUtils.lerp(thunderMinDelay, thunderMaxDelay, Math.random()),
        });
    };

    private readonly _onHorn = (): void => {
        this.play(SoundId.HORN);
    };

    private readonly _onImpact = (): void => {
        const now = this._context.currentTime;
        if (now - this._lastImpactTime < this._params.impactMinInterval) return;
        this._lastImpactTime = now;
        this.play(SoundId.ROCK_IMPACT);
    };

    private readonly _onHullBreak = (): void => {
        this.play(SoundId.SINK, { delay: this._params.sinkDelay });
        this._sinkDuck = 1;
    };

    private readonly _onLampOverload = (): void => {
        this.playAt(SoundId.LAMP_OVERLOAD, LampModel.pivotX, LampModel.pivotHeight, LampModel.pivotZ);
    };

    private readonly _onLampRecover = (): void => {
        this.playAt(SoundId.LAMP_RECALIBRATED, LampModel.pivotX, LampModel.pivotHeight, LampModel.pivotZ);
    };

    private readonly _onWhirlpoolSwallow = (index: number): void => {
        this.playAt(SoundId.WHIRLPOOL_SWALLOW, TyphoonModel.getWhirlpoolX(index), 0, TyphoonModel.getWhirlpoolZ(index));
    };

    private readonly _onTentacleSlam = (tentacle: Readonly<Tentacle>): void => {
        this._kraken.playSlam(tentacle);
    };

    private readonly _onTentacleWrap = (): void => {
        this._kraken.playRoar();
    };

    private readonly _onKrakenPhaseChange = (phase: KrakenPhase): void => {
        this._kraken.playPhase(phase);
    };

    private readonly _onKrakenBeat = (beat: number): void => {
        this._kraken.playEyeBeat(beat);
    };

    private readonly _onKrakenEyeOpen = (): void => {
        this._kraken.playEyeOpen();
    };

    private readonly _onKrakenEyeClose = (): void => {
        this._kraken.playEyeClose();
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

    public play(id: SoundId, options?: Partial<Readonly<VoiceOptions>>): void {
        const voiceOptions = this._voiceOptions;
        voiceOptions.volume = options?.volume ?? 1;
        voiceOptions.pan = options?.pan ?? 0;
        voiceOptions.rate = options?.rate ?? 1;
        voiceOptions.cutoff = options?.cutoff ?? AudioManager._MAX_CUTOFF;
        voiceOptions.delay = options?.delay ?? 0;
        this._playWithOptions(id, voiceOptions);
    }

    public playAt(id: SoundId, x: number, y: number, z: number): void {
        const buffer = this._getBuffer(id);
        if (this._context.state !== 'running') return;
        const sound = SoundRegistry.get(id);
        this._voices.playAt(buffer, this._mixer.getBus(sound.busId), sound, x, y, z);
        this._duckFor(sound.duckAmount, buffer);
    }

    private readonly _playAt = (id: SoundId, x: number, y: number, z: number): void => {
        this.playAt(id, x, y, z);
    };

    private readonly _createEmitter = (id: SoundId): AudioEmitter => {
        return this.createEmitter(id);
    };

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

    private readonly _playWithOptions = (id: SoundId, options: Readonly<VoiceOptions>): void => {
        const buffer = this._getBuffer(id);
        if (this._context.state !== 'running') return;
        const sound = SoundRegistry.get(id);
        this._voices.play(buffer, this._mixer.getBus(sound.busId), sound, options);
        this._duckFor(sound.duckAmount, buffer);
    };

    private readonly _playVolume = (id: SoundId, volume: number): void => {
        this.play(id, { volume });
    };

    private _getBuffer(id: AudioId): AudioBuffer {
        const buffer = this._buffers.get(id);
        if (!buffer) throw new Error(`[AudioManager]: Sound '${id}' is not loaded`);
        return buffer;
    }

    private readonly _getSoundBuffer = (id: SoundId): AudioBuffer => {
        return this._getBuffer(id);
    };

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

    private _duckFor(duckAmount: number, buffer: AudioBuffer): void {
        if (duckAmount <= 0) return;
        this._mixer.duck(duckAmount, buffer.duration);
    }

    private _getStorm(): number {
        if (ViewpointModel.isOnLighthouse) return this._params.menuStorm;
        return StormModel.intensity;
    }

    private _getBedLevel(): number {
        if (!GameManager.isRunning) return 0;
        switch (GameModel.state) {
            case GameState.MENU:
                return this._params.menuLevel;
            case GameState.REPAIR:
            case GameState.OUTRO:
                return this._params.finishedLevel;
            default:
                return 1;
        }
    }

    private _isBoatSailing(): boolean {
        return AudioManager._SAILING_STATES.includes(GameModel.state);
    }

    private _getEngineLevel(): number {
        if (!GameManager.isRunning) return 0;
        if (this._isBoatSailing()) return 1;
        if (GameModel.state === GameState.CALIBRATION) return this._params.calibrationEngineLevel;
        return 0;
    }

    private _getSnapshotId(): AudioSnapshotId {
        const debugSnapshot = this._debugParams.snapshot;
        if (debugSnapshot !== AudioDebugSnapshot.AUTO) return debugSnapshot;
        if (!GameManager.isRunning) return AudioSnapshotId.DEFAULT;
        if (GameModel.isInCutscene) return AudioSnapshotId.CUTSCENE;
        if (GameModel.state === GameState.GAME_OVER) return AudioSnapshotId.GAME_OVER;
        if (GameModel.state === GameState.SAILING && LampModel.charge <= 0) return AudioSnapshotId.LAMP_OFF;
        if (GameModel.state === GameState.SAILING && KrakenModel.phase === KrakenPhase.WATCH)
            return AudioSnapshotId.KRAKEN_WATCH;
        return AudioSnapshotId.DEFAULT;
    }

    private _areWhalesHeard(): boolean {
        return GameManager.isRunning && this._isBoatSailing() && KrakenModel.phase === KrakenPhase.DORMANT;
    }

    private _isKrakenHeard(): boolean {
        return GameManager.isRunning && AudioManager._KRAKEN_STATES.includes(GameModel.state);
    }

    private _updateAmbience(dt: number): void {
        const params = this._params;
        const bedMixTarget = MathUtils.smoothstep(this._getStorm(), params.bedMixStart, params.bedMixEnd);
        this._bedMix = MathUtils.damp(this._bedMix, bedMixTarget, params.bedMixResponse, dt);
        this._sinkDuck = Math.max(0, this._sinkDuck - dt / params.sinkDuckRecovery);
        const level = this._getBedLevel() * (1 - params.sinkDuck * this._sinkDuck);
        this._ambience.setBedLevel(AmbienceBedId.WAVES, level * (params.wavesBase + params.wavesStorm * this._bedMix));
        this._ambience.setBedLevel(AmbienceBedId.RAIN, level * (params.rainBase + params.rainStorm * this._bedMix));
        this._ambience.update(dt, this._areWhalesHeard());
    }

    private readonly _update = (dt: number): void => {
        this._spatial.update();
        if (!this.isLoaded) return;
        const isSailing = GameManager.isRunning && GameModel.state === GameState.SAILING;
        this._intensity = this._getIntensity();
        this._mixer.setSnapshot(this._getSnapshotId());
        this._music.update(this._getMusicId(), this._intensity);
        this._updateAmbience(dt);
        this._boat.update(dt, this._getEngineLevel(), GameManager.isRunning && this._isBoatSailing());
        this._lamp.update(dt, GyroDynamoManager.dynamoSpeed, isSailing);
        this._hazards.update(dt, isSailing);
        this._kraken.update(dt, this._isKrakenHeard());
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
        this._setupWeatherDebug(debugFolder);
        this._mixer.setupDebug(debugFolder);
        this._spatial.setupDebug(debugFolder);
        this._music.setupDebug(debugFolder);
        this._ambience.setupDebug(debugFolder);
        this._boat.setupDebug(debugFolder);
        this._lamp.setupDebug(debugFolder);
        this._hazards.setupDebug(debugFolder);
        this._kraken.setupDebug(debugFolder);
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

    private _setupWeatherDebug(folder: FolderApi): void {
        const weatherFolder = folder.addFolder({ title: 'Weather', expanded: false });
        weatherFolder.addBinding(this, 'bedMix', { readonly: true, format: (value: number) => value.toFixed(2) });
        weatherFolder.addBinding(this._params, 'menuStorm', { min: 0, max: 1, step: 0.01 });
        weatherFolder.addBinding(this._params, 'menuLevel', { min: 0, max: 1, step: 0.01 });
        weatherFolder.addBinding(this._params, 'finishedLevel', { min: 0, max: 1, step: 0.01 });
        weatherFolder.addBinding(this._params, 'bedMixStart', { min: 0, max: 1, step: 0.01 });
        weatherFolder.addBinding(this._params, 'bedMixEnd', { min: 0, max: 1, step: 0.01 });
        weatherFolder.addBinding(this._params, 'wavesBase', { min: 0, max: 2, step: 0.01 });
        weatherFolder.addBinding(this._params, 'wavesStorm', { min: 0, max: 2, step: 0.01 });
        weatherFolder.addBinding(this._params, 'rainBase', { min: 0, max: 2, step: 0.01 });
        weatherFolder.addBinding(this._params, 'rainStorm', { min: 0, max: 2, step: 0.01 });
        weatherFolder.addBinding(this._params, 'sinkDuck', { min: 0, max: 1, step: 0.01 });
        weatherFolder.addBinding(this._params, 'sinkDuckRecovery', { min: 0.1, max: 20, step: 0.1 });
        weatherFolder.addBinding(this._params, 'thunderBase', { min: 0, max: 2, step: 0.01 });
        weatherFolder.addBinding(this._params, 'thunderStorm', { min: 0, max: 2, step: 0.01 });
        weatherFolder.addBinding(this._params, 'calibrationEngineLevel', { min: 0, max: 1, step: 0.01 });
    }

    public get intensity(): number {
        return this._intensity;
    }

    public get bedMix(): number {
        return this._bedMix;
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

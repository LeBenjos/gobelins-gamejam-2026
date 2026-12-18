import { GhostPhase } from '@/constants/GhostPhase';
import { SoundId } from '@/constants/SoundId';
import { TornadoPhase } from '@/constants/TornadoPhase';
import { ZoneId } from '@/constants/ZoneId';
import BoatModel from '@/models/BoatModel';
import GhostsModel from '@/models/GhostsModel';
import StormModel from '@/models/StormModel';
import TornadoesModel from '@/models/TornadoesModel';
import TyphoonModel from '@/models/TyphoonModel';
import ZoneModel from '@/models/ZoneModel';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';
import type AudioEmitter from './AudioEmitter';
import AudioLoop, { type AudioGetBuffer } from './AudioLoop';

export type AudioCreateEmitter = (id: SoundId) => AudioEmitter;

interface AudioHazardsParams {
    tornadoLevel: number;
    tornadoHeight: number;
    whirlpoolLevel: number;
    whirlpoolHearDistance: number;
    whirlpoolFadeWidth: number;
    ghostWhisperLevel: number;
    ghostBurnLevel: number;
    ghostBurnExponent: number;
    ghostHeight: number;
    fogBellLevel: number;
    fogBellDistance: number;
    fogBellHeight: number;
    fogBellOrbitSpeed: number;
    heartbeatStartTime: number;
    heartbeatMinGain: number;
    heartbeatMaxGain: number;
    heartbeatMaxRate: number;
}

export default class AudioHazards {
    private static readonly _WHIRLPOOL_EMITTER_COUNT: number = 2;
    private static readonly _SILENT: number = 0.001;
    private static readonly _DEFAULT_PARAMS: AudioHazardsParams = {
        tornadoLevel: 1,
        tornadoHeight: 4,
        whirlpoolLevel: 1,
        whirlpoolHearDistance: 80,
        whirlpoolFadeWidth: 25,
        ghostWhisperLevel: 1,
        ghostBurnLevel: 1,
        ghostBurnExponent: 0.5,
        ghostHeight: 1.5,
        fogBellLevel: 1,
        fogBellDistance: 35,
        fogBellHeight: 1,
        fogBellOrbitSpeed: 4,
        heartbeatStartTime: 25,
        heartbeatMinGain: 0.35,
        heartbeatMaxGain: 1,
        heartbeatMaxRate: 1.35,
    };

    private readonly _params: AudioHazardsParams = { ...AudioHazards._DEFAULT_PARAMS };
    private readonly _createEmitter: AudioCreateEmitter;
    private readonly _heartbeat: AudioLoop;
    private readonly _tornadoWinds: AudioEmitter[] = [];
    private readonly _whirlpoolChurns: AudioEmitter[] = [];
    private readonly _ghostWhispers: AudioEmitter[] = [];
    private readonly _ghostBurns: AudioEmitter[] = [];
    private readonly _nearestWhirlpools: number[] = [];
    private readonly _nearestDistances: number[] = [];
    private _fogBell: AudioEmitter | null = null;
    private _fogBellAngle = Math.random() * Math.PI * 2;

    private static _Drive(emitter: AudioEmitter, volume: number, x: number, y: number, z: number): void {
        if (volume <= AudioHazards._SILENT) {
            if (emitter.isPlaying) emitter.stop();
            return;
        }
        emitter.setPosition(x, y, z);
        emitter.setVolume(volume);
        if (!emitter.isPlaying) emitter.start();
    }

    constructor(
        context: AudioContext,
        output: AudioNode,
        getBuffer: AudioGetBuffer,
        createEmitter: AudioCreateEmitter
    ) {
        this._createEmitter = createEmitter;
        this._heartbeat = new AudioLoop(context, output, SoundId.STORM_HEARTBEAT, getBuffer);
    }

    private _generateEmitters(): void {
        this._tornadoWinds.push(...TornadoesModel.tornadoes.map(() => this._createEmitter(SoundId.TORNADO_WIND)));
        for (let index = 0; index < AudioHazards._WHIRLPOOL_EMITTER_COUNT; index++) {
            this._whirlpoolChurns.push(this._createEmitter(SoundId.WHIRLPOOL_CHURN));
            this._nearestWhirlpools.push(-1);
            this._nearestDistances.push(Infinity);
        }
        this._ghostWhispers.push(...GhostsModel.ghosts.map(() => this._createEmitter(SoundId.GHOST_WHISPERS)));
        this._ghostBurns.push(...GhostsModel.ghosts.map(() => this._createEmitter(SoundId.GHOST_BURN)));
        this._fogBell = this._createEmitter(SoundId.FOG_BELL);
    }

    public update(dt: number, isActive: boolean): void {
        if (!this._fogBell) this._generateEmitters();
        if (!isActive) {
            this._silence();
            return;
        }
        this._updateTornadoes();
        this._updateWhirlpools();
        this._updateGhosts();
        this._updateFogBell(dt);
        this._updateHeartbeat();
    }

    private _silence(): void {
        for (const emitter of this._tornadoWinds) AudioHazards._Drive(emitter, 0, 0, 0, 0);
        for (const emitter of this._whirlpoolChurns) AudioHazards._Drive(emitter, 0, 0, 0, 0);
        for (const emitter of this._ghostWhispers) AudioHazards._Drive(emitter, 0, 0, 0, 0);
        for (const emitter of this._ghostBurns) AudioHazards._Drive(emitter, 0, 0, 0, 0);
        if (this._fogBell) AudioHazards._Drive(this._fogBell, 0, 0, 0, 0);
        this._heartbeat.update(0, 1);
    }

    private _updateTornadoes(): void {
        const { tornadoLevel, tornadoHeight } = this._params;
        const tornadoes = TornadoesModel.tornadoes;
        for (let index = 0; index < this._tornadoWinds.length; index++) {
            const tornado = tornadoes[index];
            const emitter = this._tornadoWinds[index];
            if (!tornado || !emitter) continue;
            const volume = tornado.phase === TornadoPhase.IDLE ? 0 : tornado.presence * tornadoLevel;
            AudioHazards._Drive(emitter, volume, tornado.x, tornadoHeight, tornado.z);
        }
    }

    private _updateWhirlpools(): void {
        const { whirlpoolLevel, whirlpoolHearDistance, whirlpoolFadeWidth } = this._params;
        this._findNearestWhirlpools();
        for (let slot = 0; slot < this._whirlpoolChurns.length; slot++) {
            const emitter = this._whirlpoolChurns[slot];
            const index = this._nearestWhirlpools[slot] ?? -1;
            const distance = this._nearestDistances[slot] ?? Infinity;
            if (!emitter) continue;
            if (index < 0) {
                AudioHazards._Drive(emitter, 0, 0, 0, 0);
                continue;
            }
            const hearing =
                whirlpoolFadeWidth > 0
                    ? MathUtils.clamp((whirlpoolHearDistance - distance) / whirlpoolFadeWidth, 0, 1)
                    : 1;
            AudioHazards._Drive(
                emitter,
                hearing * whirlpoolLevel,
                TyphoonModel.getWhirlpoolX(index),
                0,
                TyphoonModel.getWhirlpoolZ(index)
            );
        }
    }

    private _findNearestWhirlpools(): void {
        const nearest = this._nearestWhirlpools;
        const distances = this._nearestDistances;
        nearest.fill(-1);
        distances.fill(Infinity);
        const hearDistance = this._params.whirlpoolHearDistance;
        for (let index = 0; index < TyphoonModel.whirlpoolCount; index++) {
            const distance = Math.hypot(
                TyphoonModel.getWhirlpoolX(index) - BoatModel.x,
                TyphoonModel.getWhirlpoolZ(index) - BoatModel.z
            );
            if (distance >= hearDistance) continue;
            for (let slot = 0; slot < nearest.length; slot++) {
                if (distance >= (distances[slot] ?? Infinity)) continue;
                for (let shifted = nearest.length - 1; shifted > slot; shifted--) {
                    nearest[shifted] = nearest[shifted - 1] ?? -1;
                    distances[shifted] = distances[shifted - 1] ?? Infinity;
                }
                nearest[slot] = index;
                distances[slot] = distance;
                break;
            }
        }
    }

    private _updateGhosts(): void {
        const { ghostWhisperLevel, ghostBurnLevel, ghostBurnExponent, ghostHeight } = this._params;
        const ghosts = GhostsModel.ghosts;
        for (let index = 0; index < this._ghostWhispers.length; index++) {
            const ghost = ghosts[index];
            const whispers = this._ghostWhispers[index];
            const burn = this._ghostBurns[index];
            if (!ghost || !whispers || !burn) continue;
            const isIdle = ghost.phase === GhostPhase.IDLE;
            const whisperVolume = isIdle ? 0 : ghost.presence * (1 - ghost.exposure) * ghostWhisperLevel;
            const burnVolume = isIdle ? 0 : ghost.presence * ghost.exposure ** ghostBurnExponent * ghostBurnLevel;
            AudioHazards._Drive(whispers, whisperVolume, ghost.x, ghostHeight, ghost.z);
            AudioHazards._Drive(burn, burnVolume, ghost.x, ghostHeight, ghost.z);
        }
    }

    private _updateFogBell(dt: number): void {
        if (!this._fogBell) return;
        const { fogBellLevel, fogBellDistance, fogBellHeight, fogBellOrbitSpeed } = this._params;
        this._fogBellAngle += MathUtils.degToRad(fogBellOrbitSpeed) * dt;
        AudioHazards._Drive(
            this._fogBell,
            ZoneModel.getBoatWeight(ZoneId.FOG) * fogBellLevel,
            BoatModel.x + Math.sin(this._fogBellAngle) * fogBellDistance,
            fogBellHeight,
            BoatModel.z + Math.cos(this._fogBellAngle) * fogBellDistance
        );
    }

    private _updateHeartbeat(): void {
        const { heartbeatStartTime, heartbeatMinGain, heartbeatMaxGain, heartbeatMaxRate } = this._params;
        const remaining = StormModel.remainingTime;
        if (heartbeatStartTime <= 0 || remaining <= 0 || remaining > heartbeatStartTime) {
            this._heartbeat.update(0, 1);
            return;
        }
        const urgency = 1 - remaining / heartbeatStartTime;
        this._heartbeat.update(
            MathUtils.lerp(heartbeatMinGain, heartbeatMaxGain, urgency),
            MathUtils.lerp(1, heartbeatMaxRate, urgency)
        );
    }

    public setupDebug(folder: FolderApi): void {
        const hazardsFolder = folder.addFolder({ title: 'Hazards', expanded: false });
        hazardsFolder.addBinding(this._params, 'tornadoLevel', { min: 0, max: 3, step: 0.01 });
        hazardsFolder.addBinding(this._params, 'tornadoHeight', { min: 0, max: 20, step: 0.5 });
        hazardsFolder.addBinding(this._params, 'whirlpoolLevel', { min: 0, max: 3, step: 0.01 });
        hazardsFolder.addBinding(this._params, 'whirlpoolHearDistance', { min: 10, max: 200, step: 1 });
        hazardsFolder.addBinding(this._params, 'whirlpoolFadeWidth', { min: 0, max: 100, step: 1 });
        hazardsFolder.addBinding(this._params, 'ghostWhisperLevel', { min: 0, max: 3, step: 0.01 });
        hazardsFolder.addBinding(this._params, 'ghostBurnLevel', { min: 0, max: 3, step: 0.01 });
        hazardsFolder.addBinding(this._params, 'ghostBurnExponent', { min: 0.1, max: 3, step: 0.05 });
        hazardsFolder.addBinding(this._params, 'ghostHeight', { min: 0, max: 10, step: 0.1 });
        hazardsFolder.addBinding(this._params, 'fogBellLevel', { min: 0, max: 3, step: 0.01 });
        hazardsFolder.addBinding(this._params, 'fogBellDistance', { min: 5, max: 150, step: 1 });
        hazardsFolder.addBinding(this._params, 'fogBellHeight', { min: 0, max: 20, step: 0.5 });
        hazardsFolder.addBinding(this._params, 'fogBellOrbitSpeed', { min: 0, max: 45, step: 0.5 });
        hazardsFolder.addBinding(this._params, 'heartbeatStartTime', { min: 0, max: 120, step: 1 });
        hazardsFolder.addBinding(this._params, 'heartbeatMinGain', { min: 0, max: 2, step: 0.01 });
        hazardsFolder.addBinding(this._params, 'heartbeatMaxGain', { min: 0, max: 2, step: 0.01 });
        hazardsFolder.addBinding(this._params, 'heartbeatMaxRate', { min: 0.5, max: 2, step: 0.01 });
    }
}

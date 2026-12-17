import { GameOverTextId } from '@/constants/GameOverTextId';
import { GameState } from '@/constants/GameState';
import HullModel from '@/models/HullModel';
import LighthouseModel from '@/models/LighthouseModel';
import StormModel from '@/models/StormModel';
import TutorialModel from '@/models/TutorialModel';
import { Action } from '@benjos/cookware';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

interface GameModelParams {
    maxCalibrationMovement: number;
}

class GameModel {
    private static readonly _SEQUENCE: readonly [GameState, ...GameState[]] = [
        GameState.MENU,
        GameState.TUTORIAL,
        GameState.CALIBRATION,
        GameState.READY,
        GameState.SAILING,
        GameState.REPAIR,
    ];
    private static readonly _LIGHTHOUSE_LIT_STATES: readonly GameState[] = [GameState.MENU, GameState.TUTORIAL];
    private static readonly _DEFAULT_PARAMS: GameModelParams = {
        maxCalibrationMovement: 10,
    };
    private static readonly _GAME_OVER_TEXT_IDS: readonly [GameOverTextId, ...GameOverTextId[]] = [
        GameOverTextId.LAST_PASSAGE,
        GameOverTextId.DARK_LIGHTHOUSE,
        GameOverTextId.KEPT_BY_THE_SEA,
        GameOverTextId.STORM_WON,
    ];

    private readonly _params: GameModelParams = { ...GameModel._DEFAULT_PARAMS };
    private _state: GameState = GameModel._SEQUENCE[0];
    private _stateTime = 0;
    private _elapsedTime = 0;
    private _hasCalibrationStarted = false;
    private _hasCalibrationFailed = false;
    private _gameOverTextId: GameOverTextId = GameModel._GAME_OVER_TEXT_IDS[0];
    public readonly onStateChange = new Action<[GameState]>();

    public init(): void {
        this._addCallbacks();
    }

    public reset(state: GameState): void {
        this._elapsedTime = 0;
        this._stateTime = 0;
        this._setState(state);
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        HullModel.onBreak.add(this._onHullBreak);
        StormModel.onTimeOut.add(this._onStormTimeOut);
        LighthouseModel.onReach.add(this._onLighthouseReach);
        TutorialModel.onComplete.add(this._onTutorialComplete);
    }

    private _removeCallbacks(): void {
        HullModel.onBreak.remove(this._onHullBreak);
        StormModel.onTimeOut.remove(this._onStormTimeOut);
        LighthouseModel.onReach.remove(this._onLighthouseReach);
        TutorialModel.onComplete.remove(this._onTutorialComplete);
    }

    public next(): void {
        const index = GameModel._SEQUENCE.indexOf(this._state);
        this._setState(GameModel._SEQUENCE[index + 1] ?? GameModel._SEQUENCE[0]);
    }

    public jumpTo(state: GameState): void {
        this._setState(state);
    }

    private _setState(state: GameState): void {
        if (state === this._state) return;
        this._state = state;
        this._stateTime = 0;
        this._hasCalibrationStarted = false;
        this._hasCalibrationFailed = false;
        this.onStateChange.execute(state);
    }

    private _endInGameOver(): void {
        if (this._state !== GameState.SAILING) return;
        this._gameOverTextId = this._pickGameOverTextId();
        this._setState(GameState.GAME_OVER);
    }

    private _pickGameOverTextId(): GameOverTextId {
        const ids = GameModel._GAME_OVER_TEXT_IDS;
        const id = ids[Math.floor(Math.random() * (ids.length - 1))] ?? ids[0];
        if (id !== this._gameOverTextId) return id;
        return ids[ids.length - 1] ?? ids[0];
    }

    private readonly _onHullBreak = (): void => {
        this._endInGameOver();
    };

    private readonly _onStormTimeOut = (): void => {
        this._endInGameOver();
    };

    private readonly _onLighthouseReach = (): void => {
        if (this._state !== GameState.SAILING) return;
        this.next();
    };

    private readonly _onTutorialComplete = (): void => {
        if (this._state !== GameState.TUTORIAL) return;
        this.next();
    };

    public update(dt: number): void {
        this._stateTime += dt;
        if (this._state === GameState.SAILING) this._elapsedTime += dt;
    }

    public startCalibration(): void {
        if (this._state !== GameState.CALIBRATION) return;
        this._hasCalibrationStarted = true;
        this._hasCalibrationFailed = false;
    }

    public endCalibration(movement: number): void {
        if (this._state !== GameState.CALIBRATION || !this._hasCalibrationStarted) return;
        this._hasCalibrationStarted = false;
        if (movement > this._params.maxCalibrationMovement * MathUtils.DEG2RAD) {
            this._hasCalibrationFailed = true;
            return;
        }
        this.next();
    }

    public setupDebug(folder: FolderApi): void {
        const gameFolder = folder.addFolder({ title: 'Game Model', expanded: false });
        gameFolder.addBinding(this, 'state', { readonly: true });
        gameFolder.addBinding(this, 'elapsedTime', { readonly: true });
        gameFolder.addBinding(this, 'gameOverTextId', { readonly: true });
        gameFolder.addBinding(this._params, 'maxCalibrationMovement', { min: 1, max: 45, step: 1 });
    }

    public get state(): GameState {
        return this._state;
    }

    public get isLighthouseLit(): boolean {
        return GameModel._LIGHTHOUSE_LIT_STATES.includes(this._state) && !LighthouseModel.isGlitching;
    }

    public get lighthousePower(): number {
        if (GameModel._LIGHTHOUSE_LIT_STATES.includes(this._state)) return 1;
        return LighthouseModel.lightPower;
    }

    public get stateTime(): number {
        return this._stateTime;
    }

    public get elapsedTime(): number {
        return this._elapsedTime;
    }

    public get gameOverTextId(): GameOverTextId {
        return this._gameOverTextId;
    }

    public get isCalibrating(): boolean {
        return this._hasCalibrationStarted;
    }

    public get hasCalibrationFailed(): boolean {
        return this._hasCalibrationFailed;
    }
}

export default new GameModel();

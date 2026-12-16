import { GameState } from '@/constants/GameState';
import HullModel from '@/models/HullModel';
import LighthouseModel from '@/models/LighthouseModel';
import { Action } from '@benjos/cookware';
import type { FolderApi } from 'tweakpane';

class GameModel {
    private static readonly _SEQUENCE: readonly [GameState, ...GameState[]] = [
        GameState.MENU,
        GameState.CALIBRATION,
        GameState.SAILING,
        GameState.REPAIR,
    ];

    private _state: GameState = GameModel._SEQUENCE[0];
    private _stateTime = 0;
    private _elapsedTime = 0;
    private _hasCalibrationStarted = false;
    public readonly onStateChange = new Action<[GameState]>();

    public init(): void {
        this._addCallbacks();
    }

    public reset(): void {
        this._elapsedTime = 0;
        this._stateTime = 0;
        this._setState(GameModel._SEQUENCE[0]);
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        HullModel.onBreak.add(this._onHullBreak);
        LighthouseModel.onReach.add(this._onLighthouseReach);
    }

    private _removeCallbacks(): void {
        HullModel.onBreak.remove(this._onHullBreak);
        LighthouseModel.onReach.remove(this._onLighthouseReach);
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
        this.onStateChange.execute(state);
    }

    private readonly _onHullBreak = (): void => {
        if (this._state !== GameState.SAILING) return;
        this._setState(GameState.GAME_OVER);
    };

    private readonly _onLighthouseReach = (): void => {
        if (this._state !== GameState.SAILING) return;
        this.next();
    };

    public update(dt: number): void {
        this._stateTime += dt;
        if (this._state === GameState.SAILING) this._elapsedTime += dt;
    }

    public updateCalibration(isCalibrating: boolean): void {
        if (this._state !== GameState.CALIBRATION) return;
        if (isCalibrating) {
            this._hasCalibrationStarted = true;
            return;
        }
        if (this._hasCalibrationStarted) this.next();
    }

    public setupDebug(folder: FolderApi): void {
        const gameFolder = folder.addFolder({ title: 'Game Model', expanded: false });
        gameFolder.addBinding(this, 'state', { readonly: true });
        gameFolder.addBinding(this, 'elapsedTime', { readonly: true });
    }

    public get state(): GameState {
        return this._state;
    }

    public get stateTime(): number {
        return this._stateTime;
    }

    public get elapsedTime(): number {
        return this._elapsedTime;
    }
}

export default new GameModel();

import { GameState } from '@/constants/GameState';
import { Action } from '@benjos/cookware';
import type { FolderApi } from 'tweakpane';

class GameModel {
    private static readonly _SEQUENCE: readonly [GameState, ...GameState[]] = [GameState.SAILING];

    private _state: GameState = GameModel._SEQUENCE[0];
    private _elapsedTime = 0;
    public readonly onStateChange = new Action<[GameState]>();

    public reset(): void {
        this._elapsedTime = 0;
        this._setState(GameModel._SEQUENCE[0]);
    }

    public next(): void {
        const index = GameModel._SEQUENCE.indexOf(this._state);
        this._setState(GameModel._SEQUENCE[index + 1] ?? GameModel._SEQUENCE[0]);
    }

    private _setState(state: GameState): void {
        if (state === this._state) return;
        this._state = state;
        this.onStateChange.execute(state);
    }

    public update(dt: number): void {
        if (this._state === GameState.SAILING) this._elapsedTime += dt;
    }

    public setupDebug(folder: FolderApi): void {
        const gameFolder = folder.addFolder({ title: 'Game Model', expanded: false });
        gameFolder.addBinding(this, 'state', { readonly: true });
        gameFolder.addBinding(this, 'elapsedTime', { readonly: true });
    }

    public get state(): GameState {
        return this._state;
    }

    public get elapsedTime(): number {
        return this._elapsedTime;
    }
}

export default new GameModel();

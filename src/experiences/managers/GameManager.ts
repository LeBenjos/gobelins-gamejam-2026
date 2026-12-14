import { AxisGamepadId } from '@/constants/AxisGamepadId';
import { GameState } from '@/constants/GameState';
import AxisManager from '@/managers/AxisManager';
import DebugManager from '@/managers/DebugManager';
import TickerManager from '@/managers/TickerManager';
import BoatModel from '@/models/BoatModel';
import GameModel from '@/models/GameModel';
import HullModel from '@/models/HullModel';
import LevelModel from '@/models/LevelModel';
import RocksModel from '@/models/RocksModel';

interface GameParams {
    gameOverDuration: number;
}

class GameManager {
    private static readonly _DEBUG_TITLE: string = 'Game';
    private static readonly _THROTTLE_GAMEPAD_ID: AxisGamepadId = AxisGamepadId.GAMEPAD_1;
    private static readonly _STEER_GAMEPAD_ID: AxisGamepadId = AxisGamepadId.GAMEPAD_2;
    private static readonly _DEFAULT_PARAMS: GameParams = {
        gameOverDuration: 3,
    };

    private readonly _params: GameParams = { ...GameManager._DEFAULT_PARAMS };
    private _isRunning = false;

    public init(): void {
        TickerManager.add(this._update);
        if (DebugManager.isActive) this._setupDebug();
    }

    public start(): void {
        this._resetModels();
        this._isRunning = true;
    }

    public stop(): void {
        this._isRunning = false;
    }

    private _resetModels(): void {
        BoatModel.reset();
        HullModel.reset();
        RocksModel.reset();
        GameModel.reset();
    }

    private _updateModels(dt: number): void {
        GameModel.update(dt);
        switch (GameModel.state) {
            case GameState.SAILING:
                this._updateSailing(dt);
                break;
            case GameState.GAME_OVER:
                this._updateGameOver();
                break;
        }
    }

    private _updateSailing(dt: number): void {
        const throttle = AxisManager.getJoystickPosition(GameManager._THROTTLE_GAMEPAD_ID).y;
        const steer = AxisManager.getJoystickPosition(GameManager._STEER_GAMEPAD_ID).x;
        HullModel.update(dt);
        BoatModel.update(dt, throttle, steer);
        LevelModel.update();
        RocksModel.update();
    }

    private _updateGameOver(): void {
        if (GameModel.stateTime >= this._params.gameOverDuration) this._resetModels();
    }

    private readonly _update = (dt: number): void => {
        if (this._isRunning) this._updateModels(dt);
    };

    private _setupDebug(): void {
        const debugFolder = DebugManager.addFolder(GameManager._DEBUG_TITLE);
        debugFolder.addBinding(this._params, 'gameOverDuration', { min: 0, max: 10, step: 0.1 });
        GameModel.setupDebug(debugFolder);
        BoatModel.setupDebug(debugFolder);
        HullModel.setupDebug(debugFolder);
        LevelModel.setupDebug(debugFolder);
        RocksModel.setupDebug(debugFolder);
    }
}

export default new GameManager();

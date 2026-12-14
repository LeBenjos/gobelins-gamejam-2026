import { AxisGamepadId } from '@/constants/AxisGamepadId';
import { GameState } from '@/constants/GameState';
import AxisManager from '@/managers/AxisManager';
import DebugManager from '@/managers/DebugManager';
import TickerManager from '@/managers/TickerManager';
import BoatModel from '@/models/BoatModel';
import GameModel from '@/models/GameModel';

class GameManager {
    private static readonly _DEBUG_TITLE: string = 'Game';
    private static readonly _THROTTLE_GAMEPAD_ID: AxisGamepadId = AxisGamepadId.GAMEPAD_1;
    private static readonly _STEER_GAMEPAD_ID: AxisGamepadId = AxisGamepadId.GAMEPAD_2;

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
        GameModel.reset();
        BoatModel.reset();
    }

    private _updateModels(dt: number): void {
        GameModel.update(dt);
        if (GameModel.state === GameState.SAILING) this._updateSailing(dt);
    }

    private _updateSailing(dt: number): void {
        const throttle = AxisManager.getJoystickPosition(GameManager._THROTTLE_GAMEPAD_ID).y;
        const steer = AxisManager.getJoystickPosition(GameManager._STEER_GAMEPAD_ID).x;
        BoatModel.update(dt, throttle, steer);
    }

    private readonly _update = (dt: number): void => {
        if (this._isRunning) this._updateModels(dt);
    };

    private _setupDebug(): void {
        const debugFolder = DebugManager.addFolder(GameManager._DEBUG_TITLE);
        GameModel.setupDebug(debugFolder);
        BoatModel.setupDebug(debugFolder);
    }
}

export default new GameManager();

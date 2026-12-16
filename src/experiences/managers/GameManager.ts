import { AxisButtonKey } from '@/constants/AxisButtonKey';
import { AxisGamepadId } from '@/constants/AxisGamepadId';
import { GameState } from '@/constants/GameState';
import AxisManager from '@/managers/AxisManager';
import DebugManager from '@/managers/DebugManager';
import GyroDynamoManager from '@/managers/GyroDynamoManager';
import TickerManager from '@/managers/TickerManager';
import BoatModel from '@/models/BoatModel';
import GameModel from '@/models/GameModel';
import HornModel from '@/models/HornModel';
import HullModel from '@/models/HullModel';
import LampModel from '@/models/LampModel';
import LevelModel, { type LevelPoint } from '@/models/LevelModel';
import LighthouseModel from '@/models/LighthouseModel';
import RocksModel from '@/models/RocksModel';
import StormModel from '@/models/StormModel';
import TyphoonModel from '@/models/TyphoonModel';
import ViewpointModel from '@/models/ViewpointModel';
import ZoneModel from '@/models/ZoneModel';

interface GameParams {
    menuInputDelay: number;
    gameOverDuration: number;
    repairDuration: number;
}

class GameManager {
    private static readonly _DEBUG_TITLE: string = 'Game';
    private static readonly _SEED_SEARCH_PARAM: string = 'seed';
    private static readonly _SEED_RANGE: number = 2 ** 32;
    private static readonly _THROTTLE_GAMEPAD_ID: AxisGamepadId = AxisGamepadId.GAMEPAD_1;
    private static readonly _STEER_GAMEPAD_ID: AxisGamepadId = AxisGamepadId.GAMEPAD_2;
    private static readonly _HORN_BUTTON_KEY: AxisButtonKey = AxisButtonKey.A;
    private static readonly _LIGHT_CUT_BUTTON_KEY: AxisButtonKey = AxisButtonKey.X;
    private static readonly _DEFAULT_PARAMS: GameParams = {
        menuInputDelay: 0.5,
        gameOverDuration: 6.5,
        repairDuration: 3,
    };

    private readonly _params: GameParams = { ...GameManager._DEFAULT_PARAMS };
    private _isRunning = false;
    declare private _urlSeed: number | null;

    public init(): void {
        this._urlSeed = this._readUrlSeed();
        TickerManager.add(this._update);
        AxisManager.onButtonDown.add(this._onButtonDown);
        ZoneModel.onForcedZoneChange.add(this._onForcedZoneChange);
        LevelModel.onGenerationChange.add(this._onGenerationChange);
        ZoneModel.onGenerationChange.add(this._onGenerationChange);
        TyphoonModel.onGenerationChange.add(this._onGenerationChange);
        GyroDynamoManager.onCalibrating.add(this._onCalibrating);
        GyroDynamoManager.onCalibrated.add(this._onCalibrated);
        if (DebugManager.isActive) this._setupDebug();
    }

    public start(): void {
        this._resetModels(this._getRunSeed());
        this._isRunning = true;
    }

    public stop(): void {
        this._isRunning = false;
    }

    private _readUrlSeed(): number | null {
        const value = new URLSearchParams(window.location.search).get(GameManager._SEED_SEARCH_PARAM);
        if (value === null) return null;
        const seed = Number(value);
        if (!Number.isInteger(seed)) throw new Error(`[GameManager]: the seed '${value}' is not an integer`);
        return seed;
    }

    private _getRunSeed(): number {
        return this._urlSeed ?? Math.floor(Math.random() * GameManager._SEED_RANGE);
    }

    private _resetModels(seed: number): void {
        LevelModel.generate(seed);
        this._generateZones(seed);
        BoatModel.reset(LevelModel.startX, LevelModel.startZ, LevelModel.startHeading);
        ViewpointModel.reset();
        HullModel.reset();
        LampModel.reset();
        RocksModel.reset();
        LighthouseModel.reset();
        StormModel.reset();
        ZoneModel.reset();
        HornModel.reset();
        GameModel.reset();
    }

    private _updateModels(dt: number): void {
        GameModel.update(dt);
        switch (GameModel.state) {
            case GameState.MENU:
                ViewpointModel.update(dt);
                StormModel.updateWeather(dt);
                LighthouseModel.updateGlitch(dt);
                break;
            case GameState.SAILING:
                this._updateSailing(dt);
                break;
            case GameState.REPAIR:
                this._updateRepair();
                break;
            case GameState.GAME_OVER:
                this._updateGameOver(dt);
                break;
        }
    }

    private _updateSailing(dt: number): void {
        const throttle = AxisManager.getJoystickPosition(GameManager._THROTTLE_GAMEPAD_ID).y;
        const steer = AxisManager.getJoystickPosition(GameManager._STEER_GAMEPAD_ID).x;
        HullModel.update(dt);
        BoatModel.update(dt, throttle, steer);
        StormModel.update(dt);
        TyphoonModel.update(dt);
        ZoneModel.update();
        HornModel.update(dt);
        LevelModel.update();
        RocksModel.update();
        LighthouseModel.update();
        LampModel.update(
            dt,
            GyroDynamoManager.yaw,
            GyroDynamoManager.pitch,
            GyroDynamoManager.dynamoSpeed,
            GyroDynamoManager.isCalibrating
        );
    }

    private _updateRepair(): void {
        if (GameModel.stateTime >= this._params.repairDuration) this._resetModels(this._getRunSeed());
    }

    private _updateGameOver(dt: number): void {
        BoatModel.sink(dt);
        LampModel.sink(dt, GyroDynamoManager.yaw, GyroDynamoManager.pitch);
        if (GameModel.stateTime >= this._params.gameOverDuration) this._resetModels(this._getRunSeed());
    }

    private _generateZones(seed: number): void {
        ZoneModel.generate(seed, LevelModel.radius, LevelModel.startX, LevelModel.startZ, this._sampleLevelPath);
        TyphoonModel.generate(seed);
    }

    private readonly _onForcedZoneChange = (): void => {
        this._generateZones(LevelModel.seed);
        RocksModel.reset();
    };

    private readonly _onGenerationChange = (): void => {
        const isSailing = GameModel.state === GameState.SAILING;
        this._resetModels(LevelModel.seed);
        if (isSailing) GameModel.jumpTo(GameState.SAILING);
    };

    private readonly _sampleLevelPath = (progress: number, out: LevelPoint): void => {
        LevelModel.getPathPoint(progress, out);
    };

    private _leaveMenu(): void {
        if (GameModel.stateTime < this._params.menuInputDelay) return;
        GameModel.next();
    }

    private readonly _onCalibrating = (): void => {
        if (this._isRunning) GameModel.startCalibration();
    };

    private readonly _onCalibrated = (): void => {
        if (this._isRunning) GameModel.endCalibration(GyroDynamoManager.calibrationMovement);
    };

    private _usePilotButton(buttonKey: AxisButtonKey): void {
        if (buttonKey === GameManager._HORN_BUTTON_KEY) HornModel.sound();
        if (buttonKey === GameManager._LIGHT_CUT_BUTTON_KEY) LampModel.cut();
    }

    private readonly _onButtonDown = (buttonKey: AxisButtonKey, gamepadId: AxisGamepadId): void => {
        if (!this._isRunning) return;
        if (GameModel.state === GameState.MENU) {
            this._leaveMenu();
            return;
        }
        const isPilot = gamepadId === GameManager._STEER_GAMEPAD_ID;
        if (GameModel.state === GameState.SAILING && isPilot) this._usePilotButton(buttonKey);
    };

    private readonly _update = (dt: number): void => {
        if (this._isRunning) this._updateModels(dt);
    };

    private _setupDebug(): void {
        const debugFolder = DebugManager.addFolder(GameManager._DEBUG_TITLE);
        debugFolder.addBinding(this._params, 'menuInputDelay', { min: 0, max: 3, step: 0.1 });
        debugFolder.addBinding(this._params, 'gameOverDuration', { min: 0, max: 10, step: 0.1 });
        debugFolder.addBinding(this._params, 'repairDuration', { min: 0, max: 10, step: 0.1 });
        GameModel.setupDebug(debugFolder);
        BoatModel.setupDebug(debugFolder);
        ViewpointModel.setupDebug(debugFolder);
        HullModel.setupDebug(debugFolder);
        LevelModel.setupDebug(debugFolder);
        RocksModel.setupDebug(debugFolder);
        LighthouseModel.setupDebug(debugFolder);
        StormModel.setupDebug(debugFolder);
        TyphoonModel.setupDebug(debugFolder);
        ZoneModel.setupDebug(debugFolder);
        HornModel.setupDebug(debugFolder);
        LampModel.setupDebug(debugFolder);
    }

    public get isRunning(): boolean {
        return this._isRunning;
    }
}

export default new GameManager();

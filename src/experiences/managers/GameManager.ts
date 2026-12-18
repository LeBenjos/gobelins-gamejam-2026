import { AxisButtonKey } from '@/constants/AxisButtonKey';
import { AxisGamepadId } from '@/constants/AxisGamepadId';
import { DebugSectionId } from '@/constants/DebugSectionId';
import { DebugStartId } from '@/constants/DebugStartId';
import { GameState } from '@/constants/GameState';
import { InputDevice } from '@/constants/InputDevice';
import { RecordStep } from '@/constants/RecordStep';
import { ZoneId } from '@/constants/ZoneId';
import AxisManager from '@/managers/AxisManager';
import DebugManager from '@/managers/DebugManager';
import DomKeyboardManager from '@/managers/doms/DomKeyboardManager';
import GyroDynamoManager from '@/managers/GyroDynamoManager';
import LeaderboardManager from '@/managers/LeaderboardManager';
import TickerManager from '@/managers/TickerManager';
import BoatModel from '@/models/BoatModel';
import GameModel from '@/models/GameModel';
import GhostsModel from '@/models/GhostsModel';
import HornModel from '@/models/HornModel';
import HullModel from '@/models/HullModel';
import KrakenModel from '@/models/KrakenModel';
import LampModel from '@/models/LampModel';
import LevelModel, { type LevelPoint } from '@/models/LevelModel';
import LighthouseModel from '@/models/LighthouseModel';
import RecordModel, { type RecordRow } from '@/models/RecordModel';
import RocksModel from '@/models/RocksModel';
import StormModel from '@/models/StormModel';
import TentaclesModel from '@/models/TentaclesModel';
import TornadoesModel from '@/models/TornadoesModel';
import TutorialModel from '@/models/TutorialModel';
import TyphoonModel from '@/models/TyphoonModel';
import ViewpointModel from '@/models/ViewpointModel';
import ZoneModel from '@/models/ZoneModel';
import DebugSectionRegistry from '@/registries/DebugSectionRegistry';
import { KeyboardCode } from '@benjos/spices';

interface ForcedZoneShortcut {
    keys: string[];
    zone: ZoneId | null;
}

interface GameParams {
    menuInputDelay: number;
    gameOverDuration: number;
    repairInputDelay: number;
}

class GameManager {
    private static readonly _DEBUG_TITLE: string = 'Game';
    private static readonly _SEED_SEARCH_PARAM: string = 'seed';
    private static readonly _SEED_RANGE: number = 2 ** 32;
    private static readonly _ZONE_SEARCH_PARAM: string = 'zone';
    private static readonly _START_SEARCH_PARAM: string = 'start';
    private static readonly _START_LEAD: number = 20;
    private static readonly _START_SECTION_IDS: ReadonlyMap<DebugStartId, DebugSectionId> = new Map<
        DebugStartId,
        DebugSectionId
    >([
        [DebugStartId.LIGHTHOUSE, DebugSectionId.ARRIVAL],
        [DebugStartId.KRAKEN, DebugSectionId.KRAKEN],
    ]);
    private static readonly _FORCED_ZONE_SHORTCUTS: readonly ForcedZoneShortcut[] = [
        { keys: [KeyboardCode.SHIFT_LEFT, KeyboardCode.DIGIT_0], zone: null },
        { keys: [KeyboardCode.SHIFT_LEFT, KeyboardCode.DIGIT_1], zone: ZoneId.NEUTRAL },
        { keys: [KeyboardCode.SHIFT_LEFT, KeyboardCode.DIGIT_2], zone: ZoneId.FOG },
        { keys: [KeyboardCode.SHIFT_LEFT, KeyboardCode.DIGIT_3], zone: ZoneId.TYPHOON },
        { keys: [KeyboardCode.SHIFT_LEFT, KeyboardCode.DIGIT_4], zone: ZoneId.GHOSTS },
        { keys: [KeyboardCode.SHIFT_LEFT, KeyboardCode.DIGIT_5], zone: ZoneId.ROCKS },
        { keys: [KeyboardCode.SHIFT_LEFT, KeyboardCode.DIGIT_6], zone: ZoneId.KRAKEN },
    ];
    private static readonly _REACH_LIGHTHOUSE_KEYS: string[] = [KeyboardCode.SHIFT_LEFT, KeyboardCode.KEY_P];
    private static readonly _PILOT_GAMEPAD_ID: AxisGamepadId = AxisGamepadId.GAMEPAD_1;
    private static readonly _CONTROLLER_STEER_GAMEPAD_ID: AxisGamepadId = AxisGamepadId.GAMEPAD_2;
    private static readonly _HORN_BUTTON_KEY: AxisButtonKey = AxisButtonKey.A;
    private static readonly _CONTROLLER_HORN_BUTTON_KEY: AxisButtonKey = AxisButtonKey.W;
    private static readonly _LIGHT_CUT_BUTTON_KEY: AxisButtonKey = AxisButtonKey.X;
    private static readonly _CONTINUE_BUTTON_KEY: AxisButtonKey = AxisButtonKey.A;
    private static readonly _SKIP_BUTTON_KEY: AxisButtonKey = AxisButtonKey.X;
    private static readonly _COMPUTER_SKIP_BUTTON_KEY: AxisButtonKey = AxisButtonKey.W;
    private static readonly _DEFAULT_PARAMS: GameParams = {
        menuInputDelay: 0.5,
        gameOverDuration: 30,
        repairInputDelay: 5.5,
    };

    private readonly _params: GameParams = { ...GameManager._DEFAULT_PARAMS };
    private readonly _arrivalPoint: LevelPoint = { x: 0, z: 0 };
    private _isRunning = false;
    private _isHoldingScreen = false;
    declare private _urlSeed: number | null;

    public init(): void {
        this._urlSeed = this._readUrlSeed();
        if (DebugManager.isActive) ZoneModel.setForcedZone(this._readUrlZone());
        TickerManager.add(this._update);
        AxisManager.onButtonDown.add(this._onButtonDown);
        ZoneModel.onForcedZoneChange.add(this._onForcedZoneChange);
        LevelModel.onGenerationChange.add(this._onGenerationChange);
        ZoneModel.onGenerationChange.add(this._onGenerationChange);
        TyphoonModel.onGenerationChange.add(this._onGenerationChange);
        GyroDynamoManager.onCalibrating.add(this._onCalibrating);
        GyroDynamoManager.onCalibrated.add(this._onCalibrated);
        GameModel.onStateChange.add(this._onGameStateChange);
        LeaderboardManager.onKeyboardInput.add(this._onKeyboardInput);
        LeaderboardManager.onKeyboardValidate.add(this._onKeyboardValidate);
        if (DebugManager.isActive) this._setupDebug();
        if (DebugManager.isActive) DomKeyboardManager.onKeyDown.add(this._onKeyDown);
        if (DebugManager.isActive) DebugManager.onSectionShow.add(this._onDebugSectionShow);
    }

    public start(): void {
        this._resetModels(this._getRunSeed(), GameState.MENU);
        if (DebugManager.isActive) this._showUrlStart();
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

    private _readUrlZone(): ZoneId | null {
        const value = new URLSearchParams(window.location.search).get(GameManager._ZONE_SEARCH_PARAM);
        if (value === null) return null;
        const zone = Object.values(ZoneId).find((id) => id === value.toUpperCase());
        if (!zone) throw new Error(`[GameManager]: the zone '${value}' does not exist`);
        return zone;
    }

    private _showUrlStart(): void {
        const value = new URLSearchParams(window.location.search).get(GameManager._START_SEARCH_PARAM);
        if (value === null) return;
        const start = Object.values(DebugStartId).find((id) => id === value.toUpperCase());
        const sectionId = start ? GameManager._START_SECTION_IDS.get(start) : undefined;
        if (!sectionId) throw new Error(`[GameManager]: the start '${value}' does not exist`);
        this._onDebugSectionShow(sectionId);
    }

    private _writeUrlStart(start: DebugStartId | null): void {
        const url = new URL(window.location.href);
        if (start) url.searchParams.set(GameManager._START_SEARCH_PARAM, start.toLowerCase());
        else url.searchParams.delete(GameManager._START_SEARCH_PARAM);
        window.history.replaceState(null, '', url);
    }

    private _writeUrlZone(): void {
        const url = new URL(window.location.href);
        if (ZoneModel.forcedZone === null) url.searchParams.delete(GameManager._ZONE_SEARCH_PARAM);
        else url.searchParams.set(GameManager._ZONE_SEARCH_PARAM, ZoneModel.forcedZone);
        window.history.replaceState(null, '', url);
    }

    private _getRunSeed(): number {
        return this._urlSeed ?? Math.floor(Math.random() * GameManager._SEED_RANGE);
    }

    private _resetModels(seed: number, state: GameState): void {
        LevelModel.generate(seed);
        this._generateZones(seed);
        BoatModel.reset(LevelModel.startX, LevelModel.startZ, LevelModel.startHeading);
        ViewpointModel.reset();
        HullModel.reset();
        LampModel.reset();
        RocksModel.reset();
        LighthouseModel.reset();
        StormModel.reset();
        TyphoonModel.reset();
        ZoneModel.reset();
        HornModel.reset();
        GhostsModel.reset();
        TornadoesModel.reset();
        KrakenModel.reset();
        TentaclesModel.reset();
        TutorialModel.reset();
        RecordModel.reset();
        GameModel.reset(state);
    }

    private _updateModels(dt: number): void {
        GameModel.update(dt);
        StormModel.updateFlash(dt);
        LighthouseModel.updateLight(dt);
        switch (GameModel.state) {
            case GameState.MENU:
                this._updateTitle(dt);
                break;
            case GameState.TUTORIAL:
                this._updateTitle(dt);
                TutorialModel.update(dt);
                break;
            case GameState.INTRO:
                this._updateTitle(dt);
                break;
            case GameState.SAILING:
                this._updateSailing(dt);
                break;
            case GameState.ARRIVAL:
                this._updateArrival(dt);
                break;
            case GameState.OUTRO:
                this._dockBoat(dt);
                break;
            case GameState.REPAIR:
                this._updateRepair(dt);
                break;
            case GameState.GAME_OVER:
                this._updateGameOver(dt);
                break;
        }
    }

    private _updateTitle(dt: number): void {
        ViewpointModel.update(dt);
        StormModel.updateWeather(dt);
        if (!GameModel.isLighthouseRepaired) LighthouseModel.updateGlitch(dt);
    }

    private _updateSailing(dt: number): void {
        const throttle = AxisManager.getJoystickPosition(GameManager._PILOT_GAMEPAD_ID).y;
        const steer = AxisManager.getJoystickPosition(this._getSteerGamepadId()).x;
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
        GhostsModel.update(dt);
        TornadoesModel.update(dt);
        KrakenModel.update(dt);
        TentaclesModel.update(dt);
    }

    private _hasController(): boolean {
        return AxisManager.isOnMachine && !GyroDynamoManager.isEmulated;
    }

    private _getSteerGamepadId(): AxisGamepadId {
        return this._hasController() ? GameManager._CONTROLLER_STEER_GAMEPAD_ID : GameManager._PILOT_GAMEPAD_ID;
    }

    private _updateArrival(dt: number): void {
        BoatModel.sailToward(dt, LighthouseModel.x, LighthouseModel.z);
        LampModel.aimAhead(dt);
        StormModel.updateWeather(dt);
        ZoneModel.update();
        LighthouseModel.update();
        GhostsModel.dismiss(dt);
        TornadoesModel.dismiss(dt);
        KrakenModel.dismiss(dt);
        TentaclesModel.dismiss(dt);
    }

    private _dockBoat(dt: number): void {
        BoatModel.dock(dt);
        LampModel.aimAhead(dt);
    }

    private _updateRepair(dt: number): void {
        this._dockBoat(dt);
        RecordModel.update(dt);
        if (RecordModel.step === RecordStep.NAMING && !LeaderboardManager.isKeyboardOpen) {
            LeaderboardManager.openKeyboard(RecordModel.nameMaxLength);
        }
    }

    private _updateGameOver(dt: number): void {
        BoatModel.sink(dt);
        TyphoonModel.swallow(dt);
        LampModel.sink(dt, GyroDynamoManager.yaw, GyroDynamoManager.pitch);
        GhostsModel.dismiss(dt);
        TornadoesModel.dismiss(dt);
        KrakenModel.drag(dt);
        TentaclesModel.drag(dt);
        if (this._isHoldingScreen) return;
        if (GameModel.stateTime >= this._params.gameOverDuration) this._resetModels(this._getRunSeed(), GameState.MENU);
    }

    private _moveBoatTo(start: DebugStartId): void {
        const radius = start === DebugStartId.KRAKEN ? ZoneModel.krakenRadius : LighthouseModel.approachRadius;
        const distance = radius + GameManager._START_LEAD;
        LevelModel.getPathPoint(LevelModel.radius - distance, this._arrivalPoint);
        const { x, z } = this._arrivalPoint;
        BoatModel.reset(x, z, Math.atan2(LighthouseModel.x - x, LighthouseModel.z - z));
    }

    private _protectRun(): void {
        HullModel.protect();
        LampModel.keepCharged();
    }

    private _generateZones(seed: number): void {
        ZoneModel.generate(seed, LevelModel.radius, LevelModel.startX, LevelModel.startZ, this._sampleLevelPath);
        TyphoonModel.generate(seed);
    }

    private readonly _onForcedZoneChange = (): void => {
        this._generateZones(LevelModel.seed);
        ZoneModel.reset();
        RocksModel.reset();
        this._writeUrlZone();
    };

    private readonly _onKeyDown = (e: KeyboardEvent): void => {
        if (e.repeat) return;
        const shortcut = GameManager._FORCED_ZONE_SHORTCUTS.find(({ keys }) => DomKeyboardManager.areAllKeysDown(keys));
        if (shortcut) ZoneModel.setForcedZone(shortcut.zone);
        if (DomKeyboardManager.areAllKeysDown(GameManager._REACH_LIGHTHOUSE_KEYS)) this._approachLighthouse();
    };

    private _approachLighthouse(): void {
        if (GameModel.state === GameState.SAILING) this._moveBoatTo(DebugStartId.LIGHTHOUSE);
    }

    private readonly _onDebugSectionShow = (sectionId: DebugSectionId): void => {
        const { state, zone, isWreck, isHeld, start } = DebugSectionRegistry.get(sectionId);
        ZoneModel.setForcedZone(zone);
        this._resetModels(LevelModel.seed, state);
        if (start) this._moveBoatTo(start);
        this._writeUrlStart(start);
        if (state === GameState.SAILING) this._protectRun();
        if (isWreck) HullModel.wreck();
        this._isHoldingScreen = isHeld;
    };

    private readonly _onGenerationChange = (): void => {
        const isSailing = GameModel.state === GameState.SAILING;
        this._resetModels(LevelModel.seed, isSailing ? GameState.SAILING : GameState.MENU);
    };

    private readonly _sampleLevelPath = (progress: number, out: LevelPoint): void => {
        LevelModel.getPathPoint(progress, out);
    };

    private _leaveMenu(buttonKey: AxisButtonKey): void {
        if (buttonKey !== GameManager._CONTINUE_BUTTON_KEY) return;
        if (GameModel.stateTime < this._params.menuInputDelay) return;
        GameModel.next();
    }

    private _useTutorialButton(buttonKey: AxisButtonKey): void {
        if (TutorialModel.pageTime < this._params.menuInputDelay) return;
        if (buttonKey === GameManager._CONTINUE_BUTTON_KEY) TutorialModel.next(GyroDynamoManager.device);
        if (this._isSkipButton(buttonKey)) TutorialModel.skip();
    }

    private _isSkipButton(buttonKey: AxisButtonKey): boolean {
        if (buttonKey === GameManager._SKIP_BUTTON_KEY) return true;
        return !AxisManager.isOnMachine && buttonKey === GameManager._COMPUTER_SKIP_BUTTON_KEY;
    }

    private _isOnMachineDevice(): boolean {
        const { device } = GyroDynamoManager;
        return device === InputDevice.MACHINE || device === InputDevice.CONTROLLER;
    }

    private _openRecord(): void {
        const canRecord = this._isOnMachineDevice();
        RecordModel.open(canRecord);
        if (canRecord) void LeaderboardManager.getRows().then(this._onRecordRows);
    }

    private _useRecordButton(buttonKey: AxisButtonKey): void {
        if (LeaderboardManager.isKeyboardOpen) return;
        if (GameModel.stateTime < this._params.repairInputDelay) return;
        if (RecordModel.step === RecordStep.ASKING) {
            this._answerRecord(buttonKey);
            return;
        }
        if (RecordModel.isDone && RecordModel.stepTime >= this._params.menuInputDelay) this._leaveRepair(buttonKey);
    }

    private _leaveRepair(buttonKey: AxisButtonKey): void {
        if (this._isSkipButton(buttonKey)) this._resetModels(this._getRunSeed(), GameState.MENU);
        else this._replay(buttonKey);
    }

    private _answerRecord(buttonKey: AxisButtonKey): void {
        if (this._isSkipButton(buttonKey)) RecordModel.decline();
        if (buttonKey === GameManager._CONTINUE_BUTTON_KEY) RecordModel.accept();
    }

    private _saveRecord(): void {
        const hasController = GyroDynamoManager.device === InputDevice.CONTROLLER;
        const row = RecordModel.submit(GameModel.elapsedTime, hasController);
        void LeaderboardManager.postRow(row).then(this._onRecordSaved, this._onRecordFailed);
    }

    private readonly _onRecordRows = (rows: RecordRow[]): void => {
        RecordModel.setRows(rows);
    };

    private readonly _onRecordSaved = (): void => {
        RecordModel.save();
    };

    private readonly _onRecordFailed = (): void => {
        RecordModel.fail();
    };

    private readonly _onKeyboardInput = (text: string): void => {
        RecordModel.type(text);
    };

    private readonly _onKeyboardValidate = (): void => {
        if (RecordModel.step !== RecordStep.NAMING) return;
        LeaderboardManager.closeKeyboard();
        if (RecordModel.hasName) this._saveRecord();
        else RecordModel.decline();
    };

    private readonly _onGameStateChange = (state: GameState): void => {
        if (state === GameState.REPAIR) this._openRecord();
        else LeaderboardManager.closeKeyboard();
    };

    private _skipCutscene(buttonKey: AxisButtonKey): void {
        if (buttonKey !== GameManager._CONTINUE_BUTTON_KEY) return;
        if (GameModel.stateTime < this._params.menuInputDelay) return;
        GameModel.endCutscene();
    }

    public endCutscene(): void {
        if (!this._isRunning || this._isHoldingScreen) return;
        GameModel.endCutscene();
    }

    private _replay(buttonKey: AxisButtonKey): void {
        if (buttonKey !== GameManager._CONTINUE_BUTTON_KEY) return;
        if (GameModel.stateTime < this._params.menuInputDelay) return;
        this._resetModels(this._getRunSeed(), GameState.CALIBRATION);
    }

    private readonly _onCalibrating = (): void => {
        if (this._isRunning) GameModel.startCalibration();
    };

    private readonly _onCalibrated = (): void => {
        if (this._isRunning) GameModel.endCalibration();
    };

    private _isHornButton(buttonKey: AxisButtonKey, gamepadId: AxisGamepadId): boolean {
        if (this._hasController()) return buttonKey === GameManager._CONTROLLER_HORN_BUTTON_KEY;
        return buttonKey === GameManager._HORN_BUTTON_KEY && gamepadId === GameManager._PILOT_GAMEPAD_ID;
    }

    private _usePilotButton(buttonKey: AxisButtonKey, gamepadId: AxisGamepadId): void {
        if (this._isHornButton(buttonKey, gamepadId)) HornModel.sound();
        const isPilot = gamepadId === GameManager._PILOT_GAMEPAD_ID;
        if (isPilot && buttonKey === GameManager._LIGHT_CUT_BUTTON_KEY) LampModel.cut();
    }

    private readonly _onButtonDown = (buttonKey: AxisButtonKey, gamepadId: AxisGamepadId): void => {
        if (!this._isRunning) return;
        if (GameModel.state === GameState.MENU) {
            this._leaveMenu(buttonKey);
            return;
        }
        if (GameModel.state === GameState.TUTORIAL) {
            this._useTutorialButton(buttonKey);
            return;
        }
        if (GameModel.isInCutscene) {
            this._skipCutscene(buttonKey);
            return;
        }
        if (GameModel.state === GameState.REPAIR) {
            this._useRecordButton(buttonKey);
            return;
        }
        if (GameModel.state === GameState.GAME_OVER) {
            this._replay(buttonKey);
            return;
        }
        if (GameModel.state === GameState.SAILING) this._usePilotButton(buttonKey, gamepadId);
    };

    private readonly _update = (dt: number): void => {
        if (this._isRunning) this._updateModels(dt);
    };

    private _setupDebug(): void {
        const debugFolder = DebugManager.addFolder(GameManager._DEBUG_TITLE);
        debugFolder.addBinding(this._params, 'menuInputDelay', { min: 0, max: 3, step: 0.1 });
        debugFolder.addBinding(this._params, 'gameOverDuration', { min: 0, max: 120, step: 1 });
        debugFolder.addBinding(this._params, 'repairInputDelay', { min: 0, max: 10, step: 0.1 });
        GameModel.setupDebug(debugFolder);
        TutorialModel.setupDebug(debugFolder);
        RecordModel.setupDebug(debugFolder);
        BoatModel.setupDebug(debugFolder);
        ViewpointModel.setupDebug(debugFolder);
        HullModel.setupDebug(debugFolder);
        LevelModel.setupDebug(debugFolder);
        RocksModel.setupDebug(debugFolder);
        LighthouseModel.setupDebug(debugFolder);
        StormModel.setupDebug(debugFolder);
        TyphoonModel.setupDebug(debugFolder);
        GhostsModel.setupDebug(debugFolder);
        TornadoesModel.setupDebug(debugFolder);
        KrakenModel.setupDebug(debugFolder);
        TentaclesModel.setupDebug(debugFolder);
        ZoneModel.setupDebug(debugFolder);
        HornModel.setupDebug(debugFolder);
        LampModel.setupDebug(debugFolder);
    }

    public get isRunning(): boolean {
        return this._isRunning;
    }
}

export default new GameManager();

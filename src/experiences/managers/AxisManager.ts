import { AxisButtonKey } from '@/constants/AxisButtonKey';
import { AxisEvent } from '@/constants/AxisEvent';
import { AxisGamepadId } from '@/constants/AxisGamepadId';
import type { AxisJoystickDirection } from '@/constants/AxisJoystickDirection';
import DomKeyboardManager from '@/managers/doms/DomKeyboardManager';
import TickerManager from '@/managers/TickerManager';
import { Action, DomUtils } from '@benjos/cookware';
import { KeyboardCode } from '@benjos/spices';
import {
    Axis,
    type AxisButton,
    type AxisButtonEvent,
    type AxisGamepadEmulator,
    type AxisJoystick,
    type AxisJoystickPosition,
    type AxisJoystickQuickMoveEvent,
    type AxisJoystickSignalFormat,
    type AxisLedGroup,
} from 'axis-api';

interface KeyboardButtonMapping {
    code: string;
    buttonKey: AxisButtonKey;
    gamepadId: AxisGamepadId;
}

export interface KeyboardJoystickMapping {
    gamepadId: AxisGamepadId;
    leftCode: string;
    rightCode: string;
    upCode: string;
    downCode: string;
}

interface GamepadButtonMapping {
    gamepadButtonIndexes: number[];
    buttonKey: AxisButtonKey;
    gamepadId: AxisGamepadId;
}

interface GamepadStickMapping {
    gamepadId: AxisGamepadId;
    xIndex: number | null;
    yIndex: number | null;
}

class AxisManager {
    private static readonly _GAMEPAD_INDEX: number = 0;
    private static readonly _EXIT_OVERLAY_SELECTOR: string = 'axis-exit-overlay';
    private static readonly _LED_STRIP_NAMES: readonly string[] = ['left-strip', 'right-strip'];
    private static readonly _GAMEPAD_LEFT_STICK_X_INDEX: number = 0;
    private static readonly _GAMEPAD_LEFT_STICK_Y_INDEX: number = 1;
    private static readonly _EMULATED_SIGNAL_FORMAT: AxisJoystickSignalFormat = { isGamepad: true };
    private static readonly _KEYBOARD_BUTTON_MAPPINGS: readonly KeyboardButtonMapping[] = [
        { code: KeyboardCode.KEY_Q, buttonKey: AxisButtonKey.A, gamepadId: AxisGamepadId.GAMEPAD_1 },
        { code: KeyboardCode.ENTER, buttonKey: AxisButtonKey.A, gamepadId: AxisGamepadId.GAMEPAD_1 },
        { code: KeyboardCode.NUMPAD_ENTER, buttonKey: AxisButtonKey.A, gamepadId: AxisGamepadId.GAMEPAD_1 },
        { code: KeyboardCode.KEY_X, buttonKey: AxisButtonKey.X, gamepadId: AxisGamepadId.GAMEPAD_1 },
        { code: KeyboardCode.KEY_C, buttonKey: AxisButtonKey.I, gamepadId: AxisGamepadId.GAMEPAD_1 },
        { code: KeyboardCode.KEY_V, buttonKey: AxisButtonKey.S, gamepadId: AxisGamepadId.GAMEPAD_1 },
        { code: KeyboardCode.KEY_B, buttonKey: AxisButtonKey.W, gamepadId: AxisGamepadId.GAMEPAD_1 },
        { code: KeyboardCode.KEY_J, buttonKey: AxisButtonKey.A, gamepadId: AxisGamepadId.GAMEPAD_2 },
        { code: KeyboardCode.KEY_K, buttonKey: AxisButtonKey.X, gamepadId: AxisGamepadId.GAMEPAD_2 },
        { code: KeyboardCode.KEY_L, buttonKey: AxisButtonKey.I, gamepadId: AxisGamepadId.GAMEPAD_2 },
        { code: KeyboardCode.SEMICOLON, buttonKey: AxisButtonKey.S, gamepadId: AxisGamepadId.GAMEPAD_2 },
        { code: KeyboardCode.SPACE, buttonKey: AxisButtonKey.W, gamepadId: AxisGamepadId.GAMEPAD_2 },
    ];
    private static readonly _KEYBOARD_JOYSTICK_MAPPINGS: readonly KeyboardJoystickMapping[] = [
        {
            gamepadId: AxisGamepadId.GAMEPAD_1,
            leftCode: KeyboardCode.KEY_A,
            rightCode: KeyboardCode.KEY_D,
            upCode: KeyboardCode.KEY_W,
            downCode: KeyboardCode.KEY_S,
        },
        {
            gamepadId: AxisGamepadId.GAMEPAD_2,
            leftCode: KeyboardCode.ARROW_LEFT,
            rightCode: KeyboardCode.ARROW_RIGHT,
            upCode: KeyboardCode.ARROW_UP,
            downCode: KeyboardCode.ARROW_DOWN,
        },
    ];
    private static readonly _GAMEPAD_BUTTON_MAPPINGS: readonly GamepadButtonMapping[] = [
        { gamepadButtonIndexes: [0], buttonKey: AxisButtonKey.A, gamepadId: AxisGamepadId.GAMEPAD_1 },
        { gamepadButtonIndexes: [1], buttonKey: AxisButtonKey.X, gamepadId: AxisGamepadId.GAMEPAD_1 },
        { gamepadButtonIndexes: [2], buttonKey: AxisButtonKey.I, gamepadId: AxisGamepadId.GAMEPAD_1 },
        { gamepadButtonIndexes: [3], buttonKey: AxisButtonKey.S, gamepadId: AxisGamepadId.GAMEPAD_1 },
        { gamepadButtonIndexes: [5], buttonKey: AxisButtonKey.W, gamepadId: AxisGamepadId.GAMEPAD_1 },
        { gamepadButtonIndexes: [13], buttonKey: AxisButtonKey.A, gamepadId: AxisGamepadId.GAMEPAD_2 },
        { gamepadButtonIndexes: [15], buttonKey: AxisButtonKey.X, gamepadId: AxisGamepadId.GAMEPAD_2 },
        { gamepadButtonIndexes: [14], buttonKey: AxisButtonKey.I, gamepadId: AxisGamepadId.GAMEPAD_2 },
        { gamepadButtonIndexes: [12], buttonKey: AxisButtonKey.S, gamepadId: AxisGamepadId.GAMEPAD_2 },
        { gamepadButtonIndexes: [4], buttonKey: AxisButtonKey.W, gamepadId: AxisGamepadId.GAMEPAD_2 },
    ];
    private static readonly _GAMEPAD_STICK_MAPPINGS: readonly GamepadStickMapping[] = [
        {
            gamepadId: AxisGamepadId.GAMEPAD_1,
            xIndex: AxisManager._GAMEPAD_LEFT_STICK_X_INDEX,
            yIndex: AxisManager._GAMEPAD_LEFT_STICK_Y_INDEX,
        },
        { gamepadId: AxisGamepadId.GAMEPAD_2, xIndex: null, yIndex: null },
    ];

    private readonly _downButtons = new Set<AxisButton>();
    private _hasPausedTicker = false;
    private _isIgnoringNextButtonDown = false;
    declare private _gamepadEmulator: AxisGamepadEmulator;
    public readonly onButtonDown = new Action<[AxisButtonKey, AxisGamepadId]>();
    public readonly onButtonUp = new Action<[AxisButtonKey, AxisGamepadId]>();
    public readonly onJoystickQuickMove = new Action<[AxisJoystickDirection, AxisGamepadId]>();

    public init(): void {
        this._gamepadEmulator = this._generateGamepadEmulator();
        this._addCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        TickerManager.add(this._update, { alwaysActive: true });
        DomKeyboardManager.onKeyDown.add(this._onKeyDown);
        DomKeyboardManager.onKeyUp.add(this._onKeyUp);
        Axis.addEventListener(AxisEvent.BUTTON_DOWN, this._onButtonDown);
        Axis.addEventListener(AxisEvent.BUTTON_UP, this._onButtonUp);
        Axis.addEventListener(AxisEvent.JOYSTICK_QUICK_MOVE, this._onJoystickQuickMove);
        Axis.addEventListener(AxisEvent.EXIT_ATTEMPTED, this._onExitAttempted);
        Axis.addEventListener(AxisEvent.EXIT_CANCELED, this._onExitCanceled);
        Axis.addEventListener(AxisEvent.SLEEP, this._onPauseRequest);
        Axis.addEventListener(AxisEvent.AWAKE, this._onResumeRequest);
    }

    private _removeCallbacks(): void {
        TickerManager.remove(this._update);
        DomKeyboardManager.onKeyDown.remove(this._onKeyDown);
        DomKeyboardManager.onKeyUp.remove(this._onKeyUp);
        Axis.removeEventListener(AxisEvent.BUTTON_DOWN, this._onButtonDown);
        Axis.removeEventListener(AxisEvent.BUTTON_UP, this._onButtonUp);
        Axis.removeEventListener(AxisEvent.JOYSTICK_QUICK_MOVE, this._onJoystickQuickMove);
        Axis.removeEventListener(AxisEvent.EXIT_ATTEMPTED, this._onExitAttempted);
        Axis.removeEventListener(AxisEvent.EXIT_CANCELED, this._onExitCanceled);
        Axis.removeEventListener(AxisEvent.SLEEP, this._onPauseRequest);
        Axis.removeEventListener(AxisEvent.AWAKE, this._onResumeRequest);
    }

    private _generateGamepadEmulator(): AxisGamepadEmulator {
        const gamepadEmulator = Axis.createGamepadEmulator(AxisManager._GAMEPAD_INDEX);
        for (const { gamepadButtonIndexes, buttonKey, gamepadId } of AxisManager._GAMEPAD_BUTTON_MAPPINGS) {
            Axis.registerGamepadEmulatorKeys(gamepadEmulator, gamepadButtonIndexes, buttonKey, gamepadId);
        }
        return gamepadEmulator;
    }

    public isButtonDown(buttonKey: AxisButtonKey, gamepadId: AxisGamepadId): boolean {
        return this._downButtons.has(this._getButton(buttonKey, gamepadId));
    }

    public getJoystickPosition(gamepadId: AxisGamepadId): Readonly<AxisJoystickPosition> {
        return this._getJoystick(gamepadId).position;
    }

    public getKeyboardButtonCodes(buttonKey: AxisButtonKey, gamepadId: AxisGamepadId): string[] {
        return AxisManager._KEYBOARD_BUTTON_MAPPINGS
            .filter((mapping) => mapping.buttonKey === buttonKey && mapping.gamepadId === gamepadId)
            .map((mapping) => mapping.code);
    }

    public getKeyboardJoystickMapping(gamepadId: AxisGamepadId): Readonly<KeyboardJoystickMapping> {
        const mapping = AxisManager._KEYBOARD_JOYSTICK_MAPPINGS.find((item) => item.gamepadId === gamepadId);
        if (!mapping) throw new Error(`[AxisManager]: no keyboard joystick mapping for gamepad ${gamepadId}`);
        return mapping;
    }

    private readonly _onButtonDown = (e: AxisButtonEvent): void => {
        if (this._hasPausedTicker || this._isIgnoringNextButtonDown) {
            this._isIgnoringNextButtonDown = false;
            return;
        }
        this._downButtons.add(e.instance);
        this.onButtonDown.execute(e.key, e.id);
    };

    private readonly _onButtonUp = (e: AxisButtonEvent): void => {
        if (!this._downButtons.delete(e.instance)) return;
        this.onButtonUp.execute(e.key, e.id);
    };

    private readonly _onJoystickQuickMove = (e: AxisJoystickQuickMoveEvent): void => {
        this.onJoystickQuickMove.execute(e.direction, e.id);
    };

    private readonly _onExitAttempted = (): void => {
        const exitOverlay = DomUtils.GetElement(
            document.documentElement,
            AxisManager._EXIT_OVERLAY_SELECTOR,
            HTMLElement
        );
        exitOverlay.style.display = this.isOnMachine ? '' : 'none';
        if (this.isOnMachine) this._onPauseRequest();
    };

    private readonly _onExitCanceled = (): void => {
        this._isIgnoringNextButtonDown = this._hasPausedTicker;
        this._onResumeRequest();
    };

    private readonly _onPauseRequest = (): void => {
        if (!TickerManager.isRunning) return;
        this._hasPausedTicker = true;
        TickerManager.pause();
    };

    private readonly _onResumeRequest = (): void => {
        if (!this._hasPausedTicker) return;
        this._hasPausedTicker = false;
        TickerManager.play();
    };

    private readonly _onKeyDown = (e: KeyboardEvent): void => {
        if (e.repeat) return;
        for (const button of this._getButtonsForKeyboardCode(e.code)) button.keydownHandler();
    };

    private readonly _onKeyUp = (e: KeyboardEvent): void => {
        for (const button of this._getButtonsForKeyboardCode(e.code)) button.keyupHandler();
    };

    private _getButtonsForKeyboardCode(code: string): AxisButton[] {
        return AxisManager._KEYBOARD_BUTTON_MAPPINGS
            .filter((mapping) => mapping.code === code)
            .map((mapping) => this._getButton(mapping.buttonKey, mapping.gamepadId));
    }

    private _emulateJoysticks(): void {
        const gamepad = this._getGamepad();
        for (const gamepadId of Object.values(AxisGamepadId)) {
            const keyboardPosition = this._getKeyboardJoystickPosition(this.getKeyboardJoystickMapping(gamepadId));
            const gamepadPosition = this._getGamepadJoystickPosition(gamepad, this._getGamepadStickMapping(gamepadId));
            this._getJoystick(gamepadId).moveHandler(
                { x: keyboardPosition.x + gamepadPosition.x, y: keyboardPosition.y + gamepadPosition.y },
                AxisManager._EMULATED_SIGNAL_FORMAT
            );
        }
    }

    private _getKeyboardJoystickPosition(mapping: KeyboardJoystickMapping): AxisJoystickPosition {
        return {
            x: this._getKeyboardDirection(mapping.leftCode, mapping.rightCode),
            y: this._getKeyboardDirection(mapping.upCode, mapping.downCode),
        };
    }

    private _getKeyboardDirection(negativeCode: string, positiveCode: string): number {
        return Number(DomKeyboardManager.isKeyDown(positiveCode)) - Number(DomKeyboardManager.isKeyDown(negativeCode));
    }

    private _getGamepadJoystickPosition(gamepad: Gamepad | null, mapping: GamepadStickMapping): AxisJoystickPosition {
        return {
            x: this._getGamepadStickValue(gamepad, mapping.xIndex),
            y: this._getGamepadStickValue(gamepad, mapping.yIndex),
        };
    }

    private _getGamepadStickValue(gamepad: Gamepad | null, index: number | null): number {
        if (!gamepad || index === null) return 0;
        return gamepad.axes[index] ?? 0;
    }

    private _getGamepad(): Gamepad | null {
        return navigator.getGamepads()[AxisManager._GAMEPAD_INDEX] ?? null;
    }

    private _getGamepadStickMapping(gamepadId: AxisGamepadId): GamepadStickMapping {
        const mapping = AxisManager._GAMEPAD_STICK_MAPPINGS.find((item) => item.gamepadId === gamepadId);
        if (!mapping) throw new Error(`[AxisManager]: no gamepad stick mapping for gamepad ${gamepadId}`);
        return mapping;
    }

    private _getButton(buttonKey: AxisButtonKey, gamepadId: AxisGamepadId): AxisButton {
        const button = Axis.buttonManager.getButton(buttonKey, gamepadId);
        if (!button) throw new Error(`[AxisManager]: no button ${buttonKey} on gamepad ${gamepadId}`);
        return button;
    }

    public setStripsColor(color: string): void {
        for (let strip = 0; strip < this.ledStripCount; strip++) this._getLedStrip(strip).setColor(color);
    }

    public setStripLedColor(strip: number, index: number, color: string): void {
        const led = this._getLedStrip(strip).leds[index];
        if (!led) throw new Error(`[AxisManager]: LED ${index} of strip ${strip} not found`);
        led.setColor(color);
    }

    private _getLedStrip(strip: number): AxisLedGroup {
        const name = AxisManager._LED_STRIP_NAMES[strip] ?? '';
        const ledStrip = Axis.ledManager.getLedGroupByName(name);
        if (!ledStrip) throw new Error(`[AxisManager]: LED strip ${strip} ('${name}') not found`);
        return ledStrip;
    }

    private _getJoystick(gamepadId: AxisGamepadId): AxisJoystick {
        return gamepadId === AxisGamepadId.GAMEPAD_1 ? Axis.joystick1 : Axis.joystick2;
    }

    private readonly _update = (): void => {
        this._gamepadEmulator.update();
        if (!this.isOnMachine) this._emulateJoysticks();
    };

    public get isOnMachine(): boolean {
        return Axis.ipcRenderer !== null;
    }

    public get ledStripCount(): number {
        return AxisManager._LED_STRIP_NAMES.length;
    }

    public get ledStripLength(): number {
        return this._getLedStrip(0).leds.length;
    }
}

export default new AxisManager();

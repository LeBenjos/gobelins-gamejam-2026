import { AxisAlternativeControllerEvent } from '@/constants/AxisAlternativeControllerEvent';
import { AxisButtonKey } from '@/constants/AxisButtonKey';
import { AxisGamepadId } from '@/constants/AxisGamepadId';
import { InputDevice } from '@/constants/InputDevice';
import AxisManager from '@/managers/AxisManager';
import DebugManager from '@/managers/DebugManager';
import DomKeyboardManager from '@/managers/doms/DomKeyboardManager';
import DomPointerManager from '@/managers/doms/DomPointerManager';
import TickerManager from '@/managers/TickerManager';
import { Action } from '@benjos/cookware';
import { KeyboardCode } from '@benjos/spices';
import {
    Axis,
    type AxisAlternativeController,
    type AxisAlternativeControllerData,
    type AxisAlternativeControllerMessageEvent,
} from 'axis-api';
import { Euler, MathUtils, Quaternion, Vector2, type EulerOrder } from 'three';

interface DynamoParams {
    deadzone: number;
    smoothing: number;
}

class GyroDynamoManager {
    private static readonly _CONTROLLER_NAME: string = 'controller-gyro-dynamo';
    private static readonly _MESSAGE_KEY: string = 'gyro';
    private static readonly _CALIBRATING_EVENT: string = 'calibrating';
    private static readonly _CALIBRATED_EVENT: string = 'calibrated';
    private static readonly _DEVICE_SEARCH_PARAM: string = 'device';
    private static readonly _DEBUG_DETECTED_DEVICE_OPTION: string = 'detected';
    private static readonly _BOARD_CLOCKWISE_SIGN: number = -1;
    private static readonly _CLOCKWISE: number = 1;
    private static readonly _COUNTER_CLOCKWISE: number = -1;
    private static readonly _CRANK_CLOCKWISE_POINTER_BUTTON: number = 0;
    private static readonly _CRANK_COUNTER_CLOCKWISE_KEYBOARD_CODE: string = KeyboardCode.KEY_R;
    private static readonly _CALIBRATE_KEYBOARD_CODE: string = KeyboardCode.KEY_E;
    private static readonly _GAMEPAD_INDEX: number = 0;
    private static readonly _GAMEPAD_RIGHT_STICK_X_INDEX: number = 2;
    private static readonly _GAMEPAD_RIGHT_STICK_Y_INDEX: number = 3;
    private static readonly _GAMEPAD_CRANK_CLOCKWISE_BUTTON_INDEX: number = 7;
    private static readonly _GAMEPAD_CRANK_COUNTER_CLOCKWISE_BUTTON_INDEX: number = 6;
    private static readonly _GAMEPAD_CALIBRATE_BUTTON_INDEX: number = 11;
    private static readonly _GAMEPAD_STICK_DEADZONE: number = 0.15;
    private static readonly _LAMP_GAMEPAD_ID: AxisGamepadId = AxisGamepadId.GAMEPAD_2;
    private static readonly _CRANK_BUTTON_KEY: AxisButtonKey = AxisButtonKey.A;
    private static readonly _CALIBRATE_BUTTON_KEY: AxisButtonKey = AxisButtonKey.X;
    private static readonly _EMULATED_MAX_YAW: number = MathUtils.degToRad(60);
    private static readonly _EMULATED_MAX_PITCH: number = MathUtils.degToRad(45);
    private static readonly _EULER_ORDER: EulerOrder = 'YXZ';
    private static readonly _PITCH_SIGN: number = -1;
    private static readonly _ROLL_SIGN: number = -1;
    private static readonly _REFERENCE_STABLE_ANGLE: number = MathUtils.degToRad(3);
    private static readonly _REFERENCE_STABLE_DURATION: number = 1;
    private static readonly _REFERENCE_MAX_WAIT: number = 3;
    private static readonly _EMULATED_CRANK_IMPULSE: number = 3.5;
    private static readonly _EMULATED_CRANK_DECAY: number = 4;
    private static readonly _EMULATED_CALIBRATION_DURATION: number = 3;
    private static readonly _MOVE_AMOUNT_TIMEOUT: number = 0.25;
    private static readonly _DEFAULT_DYNAMO_PARAMS: DynamoParams = {
        deadzone: 1,
        smoothing: 10,
    };

    private readonly _rawOrientation = new Quaternion();
    private readonly _stabilityAnchor = new Quaternion();
    private readonly _referenceInverse = new Quaternion();
    private readonly _orientation = new Quaternion();
    private readonly _euler = new Euler(0, 0, 0, GyroDynamoManager._EULER_ORDER);
    private readonly _emulatedEuler = new Euler(0, 0, 0, GyroDynamoManager._EULER_ORDER);
    private readonly _emulatedOrientation = new Quaternion();
    private readonly _emulatedSensorOrientation = new Quaternion();
    private readonly _gamepadStick = new Vector2();
    private readonly _downGamepadButtons = new Set<number>();
    private readonly _dynamoParams: DynamoParams = { ...GyroDynamoManager._DEFAULT_DYNAMO_PARAMS };
    private _moveAmount = 0;
    private _moveAmountAge = 0;
    private _dynamoSpeed = 0;
    private _emulatedMoveAmount = 0;
    private _emulatedCalibrationTime = 0;
    private _emulatedCalibrationEvent: string | undefined;
    private _emulatedDevice: InputDevice = InputDevice.KEYBOARD;
    private _forcedDevice: InputDevice | null = null;
    private readonly _debugForcedDevice = { device: GyroDynamoManager._DEBUG_DETECTED_DEVICE_OPTION };
    private _isCalibrating = false;
    private _isWaitingForReference = false;
    private _stableDuration = 0;
    private _referenceWait = 0;
    private readonly _debugCounts = { connections: 0, calibrations: 0 };
    declare private _controller: AxisAlternativeController;
    public readonly onCalibrating = new Action();
    public readonly onCalibrated = new Action();

    public init(): void {
        this._controller = this._generateController();
        this._addCallbacks();
        if (DebugManager.isActive) this._forcedDevice = this._readUrlDevice();
        if (DebugManager.isActive) this._setupDebug();
    }

    private _readUrlDevice(): InputDevice | null {
        const value = new URLSearchParams(window.location.search).get(GyroDynamoManager._DEVICE_SEARCH_PARAM);
        if (value === null) return null;
        const device = Object.values(InputDevice).find((id) => id === value.toUpperCase());
        if (!device) throw new Error(`[GyroDynamoManager]: the device '${value}' does not exist`);
        return device;
    }

    private _setForcedDevice(device: InputDevice | null): void {
        this._forcedDevice = device;
        const url = new URL(window.location.href);
        if (device === null) url.searchParams.delete(GyroDynamoManager._DEVICE_SEARCH_PARAM);
        else url.searchParams.set(GyroDynamoManager._DEVICE_SEARCH_PARAM, device.toLowerCase());
        window.history.replaceState(null, '', url);
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        TickerManager.add(this._update);
        DomKeyboardManager.onKeyDown.add(this._onKeyDown);
        DomPointerManager.onPointerDown.add(this._onPointerDown);
        DomPointerManager.onPointerMove.add(this._onPointerMove);
        AxisManager.onButtonDown.add(this._onButtonDown);
        this._controller.addEventListener(AxisAlternativeControllerEvent.CONNECTED, this._onConnect);
        this._controller.addEventListener(AxisAlternativeControllerEvent.DISCONNECTED, this._onDisconnect);
        this._controller.addEventListener(AxisAlternativeControllerEvent.MESSAGE, this._onMessage);
    }

    private _removeCallbacks(): void {
        TickerManager.remove(this._update);
        DomKeyboardManager.onKeyDown.remove(this._onKeyDown);
        DomPointerManager.onPointerDown.remove(this._onPointerDown);
        DomPointerManager.onPointerMove.remove(this._onPointerMove);
        AxisManager.onButtonDown.remove(this._onButtonDown);
        this._controller.removeEventListener(AxisAlternativeControllerEvent.CONNECTED, this._onConnect);
        this._controller.removeEventListener(AxisAlternativeControllerEvent.DISCONNECTED, this._onDisconnect);
        this._controller.removeEventListener(AxisAlternativeControllerEvent.MESSAGE, this._onMessage);
    }

    private _generateController(): AxisAlternativeController {
        return Axis.getAlternativeController(GyroDynamoManager._CONTROLLER_NAME);
    }

    public recalibrate(): void {
        if (!this.isEmulated) this._waitForReference();
    }

    public resetOrientation(): void {
        this._referenceInverse.copy(this._rawOrientation).invert();
        this._updateOrientation();
    }

    private readonly _onConnect = (): void => {
        this._debugCounts.connections++;
        this._referenceInverse.identity();
        if (!this.isEmulated) this._waitForReference();
    };

    private readonly _onDisconnect = (): void => {
        this._referenceInverse.identity();
        this._moveAmount = 0;
        this._isCalibrating = false;
        this._isWaitingForReference = false;
    };

    private readonly _onMessage = (e: AxisAlternativeControllerMessageEvent): void => {
        if (e.data.key !== GyroDynamoManager._MESSAGE_KEY) return;
        this._readOrientation(e.data);
        this._readMoveAmount(e.data.moveAmount);
        this._readCalibration(e.data.event);
    };

    private readonly _onKeyDown = (e: KeyboardEvent): void => {
        this._emulatedDevice = InputDevice.KEYBOARD;
        if (e.repeat) return;
        if (e.code === GyroDynamoManager._CRANK_COUNTER_CLOCKWISE_KEYBOARD_CODE) {
            this._crank(GyroDynamoManager._COUNTER_CLOCKWISE);
        } else if (e.code === GyroDynamoManager._CALIBRATE_KEYBOARD_CODE) {
            this._calibrateEmulated();
        }
    };

    private readonly _onPointerDown = (e: PointerEvent): void => {
        if (e.button !== GyroDynamoManager._CRANK_CLOCKWISE_POINTER_BUTTON) return;
        this._emulatedDevice = InputDevice.KEYBOARD;
        this._crank(GyroDynamoManager._CLOCKWISE);
    };

    private readonly _onPointerMove = (): void => {
        this._emulatedDevice = InputDevice.KEYBOARD;
    };

    private readonly _onButtonDown = (buttonKey: AxisButtonKey, gamepadId: AxisGamepadId): void => {
        if (!this.isEmulated || gamepadId !== GyroDynamoManager._LAMP_GAMEPAD_ID) return;
        if (buttonKey === GyroDynamoManager._CRANK_BUTTON_KEY) this._crank(GyroDynamoManager._CLOCKWISE);
        else if (buttonKey === GyroDynamoManager._CALIBRATE_BUTTON_KEY) this._calibrateEmulated();
    };

    private _readOrientation(data: AxisAlternativeControllerData): void {
        const x = this._parseField(data.x);
        const y = this._parseField(data.y);
        const z = this._parseField(data.z);
        const w = this._parseField(data.w);
        if ([x, y, z, w].some((value) => Number.isNaN(value))) return;
        this._setFromSensorFrame(this._rawOrientation, x, y, z, w);
        if (!this.isEmulated) this._endCalibration();
        if (this._isWaitingForReference) this._referenceInverse.copy(this._rawOrientation).invert();
        this._updateOrientation();
    }

    private _readMoveAmount(value: string | undefined): void {
        const moveAmount = this._parseField(value);
        if (Number.isNaN(moveAmount)) return;
        this._moveAmount = moveAmount * GyroDynamoManager._BOARD_CLOCKWISE_SIGN;
        this._moveAmountAge = 0;
    }

    private _readCalibration(event: string | undefined): void {
        if (event === GyroDynamoManager._CALIBRATING_EVENT) {
            this._debugCounts.calibrations++;
            this._isCalibrating = true;
            this.onCalibrating.execute();
        } else if (event === GyroDynamoManager._CALIBRATED_EVENT) {
            this._endCalibration();
        }
    }

    private _endCalibration(): void {
        if (!this._isCalibrating) return;
        this._isCalibrating = false;
        if (!this.isEmulated) this._waitForReference();
        this.onCalibrated.execute();
    }

    private _setFromSensorFrame(target: Quaternion, x: number, y: number, z: number, w: number): void {
        target.set(x, -z, y, w);
    }

    private _toSensorFrame(orientation: Quaternion): Quaternion {
        return this._emulatedSensorOrientation.set(orientation.x, orientation.z, -orientation.y, orientation.w);
    }

    private _waitForReference(): void {
        this._isWaitingForReference = true;
        this._stableDuration = 0;
        this._referenceWait = 0;
        this._stabilityAnchor.copy(this._rawOrientation);
    }

    private _settleReference(dt: number): void {
        this._referenceWait += dt;
        if (this._referenceWait >= GyroDynamoManager._REFERENCE_MAX_WAIT) {
            this._isWaitingForReference = false;
            return;
        }
        if (this._stabilityAnchor.angleTo(this._rawOrientation) > GyroDynamoManager._REFERENCE_STABLE_ANGLE) {
            this._stabilityAnchor.copy(this._rawOrientation);
            this._stableDuration = 0;
            return;
        }
        this._stableDuration += dt;
        if (this._stableDuration >= GyroDynamoManager._REFERENCE_STABLE_DURATION) this._isWaitingForReference = false;
    }

    private _parseField(value: string | undefined): number {
        if (value === undefined) return Number.NaN;
        return Number.parseFloat(value);
    }

    private _updateOrientation(): void {
        this._orientation.copy(this._referenceInverse).multiply(this._rawOrientation);
        this._euler.setFromQuaternion(this._orientation);
    }

    private _expireMoveAmount(dt: number): void {
        this._moveAmountAge += dt;
        if (this._moveAmountAge > GyroDynamoManager._MOVE_AMOUNT_TIMEOUT) this._moveAmount = 0;
    }

    private _smoothDynamoSpeed(dt: number): void {
        const isInDeadzone = Math.abs(this._moveAmount) < this._dynamoParams.deadzone;
        const targetSpeed = isInDeadzone ? 0 : this._moveAmount;
        this._dynamoSpeed += (targetSpeed - this._dynamoSpeed) * (1 - Math.exp(-this._dynamoParams.smoothing * dt));
    }

    private _emulate(dt: number): void {
        this._readGamepad();
        this._emulatedMoveAmount *= Math.exp(-GyroDynamoManager._EMULATED_CRANK_DECAY * dt);
        this._updateEmulatedCalibration(dt);
        const orientation = this._toSensorFrame(this._getEmulatedOrientation());
        const data: AxisAlternativeControllerData = {
            key: GyroDynamoManager._MESSAGE_KEY,
            x: String(orientation.x),
            y: String(orientation.y),
            z: String(orientation.z),
            w: String(orientation.w),
            moveAmount: String(this._emulatedMoveAmount * GyroDynamoManager._BOARD_CLOCKWISE_SIGN),
        };
        if (this._emulatedCalibrationEvent) data.event = this._emulatedCalibrationEvent;
        this._controller.messageHandler(data);
        this._emulatedCalibrationEvent = undefined;
    }

    private _readGamepad(): void {
        const gamepad = navigator.getGamepads()[GyroDynamoManager._GAMEPAD_INDEX] ?? null;
        this._gamepadStick.set(
            this._getGamepadStickValue(gamepad, GyroDynamoManager._GAMEPAD_RIGHT_STICK_X_INDEX),
            this._getGamepadStickValue(gamepad, GyroDynamoManager._GAMEPAD_RIGHT_STICK_Y_INDEX)
        );
        const isCrankingClockwise = this._isGamepadButtonPressed(
            gamepad,
            GyroDynamoManager._GAMEPAD_CRANK_CLOCKWISE_BUTTON_INDEX
        );
        const isCrankingCounterClockwise = this._isGamepadButtonPressed(
            gamepad,
            GyroDynamoManager._GAMEPAD_CRANK_COUNTER_CLOCKWISE_BUTTON_INDEX
        );
        const isCalibrating = this._isGamepadButtonPressed(gamepad, GyroDynamoManager._GAMEPAD_CALIBRATE_BUTTON_INDEX);
        if (isCrankingClockwise) this._crank(GyroDynamoManager._CLOCKWISE);
        if (isCrankingCounterClockwise) this._crank(GyroDynamoManager._COUNTER_CLOCKWISE);
        if (isCalibrating) this._calibrateEmulated();
        if (gamepad && this._isGamepadActive(gamepad)) this._emulatedDevice = InputDevice.GAMEPAD;
    }

    private _isGamepadActive(gamepad: Gamepad): boolean {
        for (const button of gamepad.buttons) {
            if (button.pressed) return true;
        }
        for (const axis of gamepad.axes) {
            if (Math.abs(axis) >= GyroDynamoManager._GAMEPAD_STICK_DEADZONE) return true;
        }
        return false;
    }

    private _isGamepadButtonPressed(gamepad: Gamepad | null, index: number): boolean {
        const isDown = gamepad?.buttons[index]?.pressed ?? false;
        const wasDown = this._downGamepadButtons.has(index);
        if (isDown) this._downGamepadButtons.add(index);
        else this._downGamepadButtons.delete(index);
        return isDown && !wasDown;
    }

    private _getGamepadStickValue(gamepad: Gamepad | null, index: number): number {
        const value = gamepad?.axes[index] ?? 0;
        return Math.abs(value) < GyroDynamoManager._GAMEPAD_STICK_DEADZONE ? 0 : value;
    }

    private _getEmulatedOrientation(): Quaternion {
        const joystick = AxisManager.getJoystickPosition(GyroDynamoManager._LAMP_GAMEPAD_ID);
        const horizontal = MathUtils.clamp(DomPointerManager.ndcX + this._gamepadStick.x + joystick.x, -1, 1);
        const vertical = MathUtils.clamp(DomPointerManager.ndcY - this._gamepadStick.y + joystick.y, -1, 1);
        this._emulatedEuler.set(
            vertical * GyroDynamoManager._EMULATED_MAX_PITCH * GyroDynamoManager._PITCH_SIGN,
            -horizontal * GyroDynamoManager._EMULATED_MAX_YAW,
            0
        );
        return this._emulatedOrientation.setFromEuler(this._emulatedEuler);
    }

    private _calibrateEmulated(): void {
        if (!this.isEmulated || this._emulatedCalibrationTime > 0) return;
        this._emulatedCalibrationTime = GyroDynamoManager._EMULATED_CALIBRATION_DURATION;
        this._emulatedCalibrationEvent = GyroDynamoManager._CALIBRATING_EVENT;
    }

    private _updateEmulatedCalibration(dt: number): void {
        if (this._emulatedCalibrationTime <= 0) return;
        this._emulatedCalibrationTime -= dt;
        if (this._emulatedCalibrationTime <= 0) this._emulatedCalibrationEvent = GyroDynamoManager._CALIBRATED_EVENT;
    }

    private _crank(direction: number): void {
        this._emulatedMoveAmount += direction * GyroDynamoManager._EMULATED_CRANK_IMPULSE;
    }

    private readonly _update = (dt: number): void => {
        if (this.isEmulated) this._emulate(dt);
        if (this._isWaitingForReference) this._settleReference(dt);
        this._expireMoveAmount(dt);
        this._smoothDynamoSpeed(dt);
    };

    private _setupDebug(): void {
        const gyroDynamoFolder = DebugManager.addFolder('Gyro Dynamo');
        this._debugForcedDevice.device = this._forcedDevice ?? GyroDynamoManager._DEBUG_DETECTED_DEVICE_OPTION;
        const forcedDeviceOptions: Record<string, string> = {
            detected: GyroDynamoManager._DEBUG_DETECTED_DEVICE_OPTION,
        };
        for (const device of Object.values(InputDevice)) forcedDeviceOptions[device] = device;
        gyroDynamoFolder
            .addBinding(this._debugForcedDevice, 'device', { label: 'forcedDevice', options: forcedDeviceOptions })
            .on('change', (event) => {
                this._setForcedDevice(Object.values(InputDevice).find((device) => device === event.value) ?? null);
            });
        gyroDynamoFolder.addBinding(this._dynamoParams, 'deadzone', { min: 0, max: 5, step: 0.05 });
        gyroDynamoFolder.addBinding(this._dynamoParams, 'smoothing', { min: 0, max: 30, step: 0.1 });
        gyroDynamoFolder.addButton({ title: 'resetOrientation' }).on('click', () => this.resetOrientation());
        gyroDynamoFolder.addBinding(this._debugCounts, 'connections', {
            readonly: true,
            format: (value: number) => value.toFixed(0),
        });
        gyroDynamoFolder.addBinding(this._debugCounts, 'calibrations', {
            readonly: true,
            format: (value: number) => value.toFixed(0),
        });
    }

    public get yaw(): number {
        return this._euler.y;
    }

    public get pitch(): number {
        return this._euler.x * GyroDynamoManager._PITCH_SIGN;
    }

    public get roll(): number {
        return this._euler.z * GyroDynamoManager._ROLL_SIGN;
    }

    public get dynamoSpeed(): number {
        return this._dynamoSpeed;
    }

    public get isEmulated(): boolean {
        return !this._controller.isConnected;
    }

    public get device(): InputDevice {
        if (this._forcedDevice !== null) return this._forcedDevice;
        if (!this.isEmulated) return InputDevice.CONTROLLER;
        if (AxisManager.isOnMachine) return InputDevice.MACHINE;
        return this._emulatedDevice;
    }

    public get isCalibrating(): boolean {
        return this._isCalibrating;
    }

    public get crankCounterClockwiseKeyboardCode(): string {
        return GyroDynamoManager._CRANK_COUNTER_CLOCKWISE_KEYBOARD_CODE;
    }
}

export default new GyroDynamoManager();

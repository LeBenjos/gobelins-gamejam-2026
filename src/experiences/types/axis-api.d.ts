declare module 'axis-api' {
    import type { AxisAlternativeControllerEvent } from '@/constants/AxisAlternativeControllerEvent';
    import type { AxisButtonKey } from '@/constants/AxisButtonKey';
    import type { AxisEvent } from '@/constants/AxisEvent';
    import type { AxisGamepadId } from '@/constants/AxisGamepadId';
    import type { AxisJoystickDirection } from '@/constants/AxisJoystickDirection';

    type AxisListener<T> = (event: T) => void;
    type AxisLauncherConnection = object;

    export interface AxisJoystickSignalFormat {
        isGamepad?: boolean;
    }

    interface AxisEventDispatcher<TEventMap> {
        addEventListener<K extends keyof TEventMap>(name: K, listener: AxisListener<TEventMap[K]>): void;
        removeEventListener<K extends keyof TEventMap>(name: K, listener: AxisListener<TEventMap[K]>): void;
    }

    export interface AxisJoystickPosition {
        x: number;
        y: number;
    }

    export interface AxisButtonEvent {
        key: AxisButtonKey;
        id: AxisGamepadId;
        keyboardKeys: string[];
        instance: AxisButton;
    }

    export interface AxisButtonDownEvent extends AxisButtonEvent {
        gamepadEmulatorKeys: number[];
    }

    export interface AxisJoystickMoveEvent {
        id: AxisGamepadId;
        position: AxisJoystickPosition;
    }

    export interface AxisJoystickQuickMoveEvent {
        id: AxisGamepadId;
        direction: AxisJoystickDirection;
    }

    interface AxisButtonEventMap {
        [AxisEvent.BUTTON_DOWN]: AxisButtonDownEvent;
        [AxisEvent.BUTTON_UP]: AxisButtonEvent;
    }

    interface AxisJoystickEventMap {
        [AxisEvent.JOYSTICK_MOVE]: AxisJoystickMoveEvent;
        [AxisEvent.JOYSTICK_QUICK_MOVE]: AxisJoystickQuickMoveEvent;
    }

    interface AxisEventMap extends AxisButtonEventMap, AxisJoystickEventMap {
        [AxisEvent.EXIT_ATTEMPTED]: undefined;
        [AxisEvent.EXIT_CANCELED]: undefined;
        [AxisEvent.EXIT_COMPLETED]: undefined;
        [AxisEvent.SLEEP]: undefined;
        [AxisEvent.AWAKE]: undefined;
    }

    export type AxisAlternativeControllerData = Record<string, string>;

    export interface AxisAlternativeControllerConnectionEvent {
        name: string;
        slot: number | null;
    }

    export interface AxisAlternativeControllerMessageEvent extends AxisAlternativeControllerConnectionEvent {
        data: AxisAlternativeControllerData;
    }

    interface AxisAlternativeControllerEventMap {
        [AxisAlternativeControllerEvent.CONNECTED]: AxisAlternativeControllerConnectionEvent;
        [AxisAlternativeControllerEvent.DISCONNECTED]: AxisAlternativeControllerConnectionEvent;
        [AxisAlternativeControllerEvent.MESSAGE]: AxisAlternativeControllerMessageEvent;
    }

    interface AxisVirtualKeyboardEventMap {
        input: string;
        keypress: string;
        validate: unknown;
    }

    export interface AxisButton extends AxisEventDispatcher<AxisButtonEventMap> {
        readonly key: AxisButtonKey;
        readonly id: AxisGamepadId;
        setLedColor(color: string): void;
        keydownHandler(): void;
        keyupHandler(): void;
    }

    export interface AxisButtonManager {
        readonly buttons: AxisButton[];
        getButton(buttonKey: AxisButtonKey, gamepadId: AxisGamepadId): AxisButton | undefined;
        getButtonsById(gamepadId: AxisGamepadId): AxisButton[];
    }

    export interface AxisJoystick extends AxisEventDispatcher<AxisJoystickEventMap> {
        readonly id: AxisGamepadId;
        readonly position: AxisJoystickPosition;
        deadzone: number;
        threshold: number;
        inputIntervalMin: number;
        inputIntervalMax: number;
        moveHandler(position: AxisJoystickPosition, signalFormat?: AxisJoystickSignalFormat): void;
        setGamepadEmulatorJoystick(gamepadEmulator: AxisGamepadEmulator, gamepadStickIndex: number): void;
    }

    export interface AxisGamepadEmulator {
        update(): void;
        isConnected(): boolean;
    }

    export interface AxisScore {
        username: string;
        value: number;
        valueString?: string;
        [key: string]: unknown;
    }

    export interface AxisSavedScore extends AxisScore {
        createdAt: string;
    }

    export interface AxisLeaderboard {
        readonly id: string;
        postScore(score: AxisScore): Promise<void>;
        getScores(): Promise<AxisSavedScore[]>;
    }

    export interface AxisSimpleKeyboard {
        setOptions(options: { maxLength?: number }): void;
    }

    export interface AxisVirtualKeyboard extends AxisEventDispatcher<AxisVirtualKeyboardEventMap> {
        readonly isOpen: boolean;
        open(): void;
        close(): void;
        getInput(): string;
    }

    export interface AxisLed {
        readonly name: string;
        setColor(color: string): void;
    }

    export interface AxisLedGroup {
        readonly name: string;
        readonly leds: AxisLed[];
        setColor(color: string): void;
    }

    export interface AxisLedManager {
        readonly leds: AxisLed[];
        readonly ledGroups: AxisLedGroup[];
        getLedByName(name: string): AxisLed | undefined;
        getLedGroupByName(name: string): AxisLedGroup | undefined;
    }

    export interface AxisAlternativeController extends AxisEventDispatcher<AxisAlternativeControllerEventMap> {
        readonly name: string;
        readonly slot: number | null;
        readonly isConnected: boolean;
        readonly data: AxisAlternativeControllerData;
        send(fields: Record<string, string | number | boolean>): boolean;
        connectHandler(slot?: number | null): void;
        disconnectHandler(): void;
        messageHandler(data: AxisAlternativeControllerData): void;
    }

    interface AxisApi extends AxisEventDispatcher<AxisEventMap> {
        readonly ipcRenderer: AxisLauncherConnection | null;
        readonly joystick1: AxisJoystick;
        readonly joystick2: AxisJoystick;
        readonly buttonManager: AxisButtonManager;
        readonly leaderboard: AxisLeaderboard | null;
        readonly virtualKeyboard: AxisVirtualKeyboard;
        readonly ledManager: AxisLedManager;
        createGamepadEmulator(gamepadIndex: number): AxisGamepadEmulator;
        registerGamepadEmulatorKeys(
            gamepadEmulator: AxisGamepadEmulator,
            gamepadButtonIndexes: number | number[],
            buttonKey: AxisButtonKey,
            gamepadId: AxisGamepadId
        ): AxisButton | undefined;
        getAlternativeController(name: string): AxisAlternativeController;
        createLeaderboard(options: { id: string }): AxisLeaderboard;
        enableMouseInteraction(speed: number): void;
        disableMouseInteraction(): void;
    }

    export const Axis: AxisApi;
}

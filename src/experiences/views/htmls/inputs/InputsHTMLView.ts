import { AxisButtonKey } from '@/constants/AxisButtonKey';
import { AxisGamepadId } from '@/constants/AxisGamepadId';
import { AxisJoystickDirection } from '@/constants/AxisJoystickDirection';
import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import AxisManager from '@/managers/AxisManager';
import TickerManager from '@/managers/TickerManager';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import { KeyboardCode } from '@benjos/spices';
import markup from './InputsHTMLView.html?raw';
import './InputsHTMLView.scss';

interface ButtonElements {
    root: HTMLLIElement;
    keyboard: HTMLElement;
}

interface GamepadElements {
    joystickDot: HTMLSpanElement;
    joystickValue: HTMLParagraphElement;
    joystickDirection: HTMLParagraphElement;
    joystickKeyboard: HTMLElement;
    buttons: Record<AxisButtonKey, ButtonElements>;
}

export default class InputsHTMLView extends HTMLViewBase {
    private static readonly _JOYSTICK_DOT_SELECTOR: string = '.inputs-joystick-dot';
    private static readonly _JOYSTICK_VALUE_SELECTOR: string = '.inputs-joystick-value';
    private static readonly _JOYSTICK_DIRECTION_SELECTOR: string = '.inputs-joystick-direction';
    private static readonly _JOYSTICK_KEYBOARD_SELECTOR: string = '.inputs-joystick-keyboard';
    private static readonly _BUTTON_KEYBOARD_SELECTOR: string = '.inputs-button-keyboard';
    private static readonly _JOYSTICK_X_PROPERTY: string = '--joystick-x';
    private static readonly _JOYSTICK_Y_PROPERTY: string = '--joystick-y';
    private static readonly _DOWN_CLASS_NAME: string = 'is-down';
    private static readonly _VALUE_DECIMALS: number = 2;
    private static readonly _DIRECTION_ARROWS: Record<AxisJoystickDirection, string> = {
        [AxisJoystickDirection.LEFT]: '←',
        [AxisJoystickDirection.RIGHT]: '→',
        [AxisJoystickDirection.UP]: '↑',
        [AxisJoystickDirection.DOWN]: '↓',
    };
    private static readonly _KEY_CODE_PREFIX: string = 'Key';
    private static readonly _CODE_LABELS: Record<string, string> = {
        [KeyboardCode.ARROW_UP]: '↑',
        [KeyboardCode.ARROW_DOWN]: '↓',
        [KeyboardCode.ARROW_LEFT]: '←',
        [KeyboardCode.ARROW_RIGHT]: '→',
        [KeyboardCode.SPACE]: 'Espace',
        [KeyboardCode.SEMICOLON]: ';',
    };

    private readonly _gamepads: Record<AxisGamepadId, GamepadElements>;

    constructor() {
        super(ViewId.HTML_INPUTS, HTMLLayerId.UI_1, DomUtils.CreateElement(markup, HTMLDivElement));
        this._gamepads = this._generateGamepads();
    }

    public override init(): void {
        this.reset();
        super.init();
        this._addCallbacks();
        this._updateJoysticks();
        this._updateButtons();
        void this._renderKeyboardLabels();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
        for (const gamepad of Object.values(this._gamepads)) gamepad.joystickDirection.textContent = '';
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        TickerManager.add(this._update);
        AxisManager.onButtonDown.add(this._onButtonChange);
        AxisManager.onButtonUp.add(this._onButtonChange);
        AxisManager.onJoystickQuickMove.add(this._onJoystickQuickMove);
    }

    private _removeCallbacks(): void {
        TickerManager.remove(this._update);
        AxisManager.onButtonDown.remove(this._onButtonChange);
        AxisManager.onButtonUp.remove(this._onButtonChange);
        AxisManager.onJoystickQuickMove.remove(this._onJoystickQuickMove);
    }

    private _generateGamepads(): Record<AxisGamepadId, GamepadElements> {
        return {
            [AxisGamepadId.GAMEPAD_1]: this._generateGamepad(AxisGamepadId.GAMEPAD_1),
            [AxisGamepadId.GAMEPAD_2]: this._generateGamepad(AxisGamepadId.GAMEPAD_2),
        };
    }

    private _generateGamepad(gamepadId: AxisGamepadId): GamepadElements {
        const gamepadElement = DomUtils.GetElement(this._htmlElement, `[data-gamepad="${gamepadId}"]`, HTMLElement);
        return {
            joystickDot: DomUtils.GetElement(gamepadElement, InputsHTMLView._JOYSTICK_DOT_SELECTOR, HTMLSpanElement),
            joystickValue: DomUtils.GetElement(
                gamepadElement,
                InputsHTMLView._JOYSTICK_VALUE_SELECTOR,
                HTMLParagraphElement
            ),
            joystickDirection: DomUtils.GetElement(
                gamepadElement,
                InputsHTMLView._JOYSTICK_DIRECTION_SELECTOR,
                HTMLParagraphElement
            ),
            joystickKeyboard: DomUtils.GetElement(
                gamepadElement,
                InputsHTMLView._JOYSTICK_KEYBOARD_SELECTOR,
                HTMLElement
            ),
            buttons: {
                [AxisButtonKey.A]: this._getButtonElements(gamepadElement, AxisButtonKey.A),
                [AxisButtonKey.X]: this._getButtonElements(gamepadElement, AxisButtonKey.X),
                [AxisButtonKey.I]: this._getButtonElements(gamepadElement, AxisButtonKey.I),
                [AxisButtonKey.S]: this._getButtonElements(gamepadElement, AxisButtonKey.S),
                [AxisButtonKey.W]: this._getButtonElements(gamepadElement, AxisButtonKey.W),
            },
        };
    }

    private _getButtonElements(gamepadElement: HTMLElement, key: AxisButtonKey): ButtonElements {
        const root = DomUtils.GetElement(gamepadElement, `[data-key="${key}"]`, HTMLLIElement);
        return {
            root,
            keyboard: DomUtils.GetElement(root, InputsHTMLView._BUTTON_KEYBOARD_SELECTOR, HTMLElement),
        };
    }

    private readonly _update = (): void => {
        this._updateJoysticks();
    };

    private readonly _onButtonChange = (key: AxisButtonKey, gamepadId: AxisGamepadId): void => {
        this._updateButton(key, gamepadId);
    };

    private readonly _onJoystickQuickMove = (direction: AxisJoystickDirection, gamepadId: AxisGamepadId): void => {
        this._gamepads[gamepadId].joystickDirection.textContent =
            `quickmove ${InputsHTMLView._DIRECTION_ARROWS[direction]}`;
    };

    private _updateJoysticks(): void {
        for (const gamepadId of Object.values(AxisGamepadId)) {
            const { x, y } = AxisManager.getJoystickPosition(gamepadId);
            const gamepad = this._gamepads[gamepadId];
            gamepad.joystickDot.style.setProperty(InputsHTMLView._JOYSTICK_X_PROPERTY, String(x));
            gamepad.joystickDot.style.setProperty(InputsHTMLView._JOYSTICK_Y_PROPERTY, String(y));
            gamepad.joystickValue.textContent = `x ${x.toFixed(InputsHTMLView._VALUE_DECIMALS)} y ${y.toFixed(InputsHTMLView._VALUE_DECIMALS)}`;
        }
    }

    private _updateButtons(): void {
        for (const gamepadId of Object.values(AxisGamepadId)) {
            for (const key of Object.values(AxisButtonKey)) this._updateButton(key, gamepadId);
        }
    }

    private _updateButton(key: AxisButtonKey, gamepadId: AxisGamepadId): void {
        this._gamepads[gamepadId].buttons[key].root.classList.toggle(
            InputsHTMLView._DOWN_CLASS_NAME,
            AxisManager.isButtonDown(key, gamepadId)
        );
    }

    private async _renderKeyboardLabels(): Promise<void> {
        const layoutMap = navigator.keyboard ? await navigator.keyboard.getLayoutMap() : null;
        for (const gamepadId of Object.values(AxisGamepadId)) {
            const gamepad = this._gamepads[gamepadId];
            gamepad.joystickKeyboard.textContent = this._getJoystickKeyboardText(gamepadId, layoutMap);
            for (const key of Object.values(AxisButtonKey)) {
                gamepad.buttons[key].keyboard.textContent = AxisManager.getKeyboardButtonCodes(key, gamepadId)
                    .map((code) => this._getKeyLabel(code, layoutMap))
                    .join(' ');
            }
        }
    }

    private _getJoystickKeyboardText(gamepadId: AxisGamepadId, layoutMap: KeyboardLayoutMap | null): string {
        const { upCode, downCode, leftCode, rightCode } = AxisManager.getKeyboardJoystickMapping(gamepadId);
        const getLabel = (code: string): string => this._getKeyLabel(code, layoutMap);
        return `↕ ${getLabel(upCode)} ${getLabel(downCode)} · ↔ ${getLabel(leftCode)} ${getLabel(rightCode)}`;
    }

    private _getKeyLabel(code: string, layoutMap: KeyboardLayoutMap | null): string {
        const layoutLabel = layoutMap?.get(code);
        if (layoutLabel) return layoutLabel.toUpperCase();
        return InputsHTMLView._CODE_LABELS[code] ?? code.replace(InputsHTMLView._KEY_CODE_PREFIX, '');
    }
}

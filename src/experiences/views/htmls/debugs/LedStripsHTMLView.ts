import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import AxisManager from '@/managers/AxisManager';
import LedManager from '@/managers/LedManager';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import markup from './LedStripsHTMLView.html?raw';
import './LedStripsHTMLView.scss';

export default class LedStripsHTMLView extends HTMLViewBase {
    private static readonly _STRIP_SELECTOR: string = '.led-strip';
    private static readonly _LED_TAG_NAME: string = 'span';
    private static readonly _LED_CLASS_NAME: string = 'led';

    private readonly _leds: HTMLSpanElement[][];

    constructor() {
        super(ViewId.HTML_LED_STRIPS, HTMLLayerId.UI_10, DomUtils.CreateElement(markup, HTMLDivElement));
        this._leds = this._generateLeds();
    }

    private _generateLeds(): HTMLSpanElement[][] {
        const strips = this._htmlElement.querySelectorAll(LedStripsHTMLView._STRIP_SELECTOR);
        return Array.from(strips, (strip) =>
            Array.from({ length: AxisManager.ledStripLength }, () => {
                const led = document.createElement(LedStripsHTMLView._LED_TAG_NAME);
                led.classList.add(LedStripsHTMLView._LED_CLASS_NAME);
                strip.appendChild(led);
                return led;
            })
        );
    }

    public override init(): void {
        this.reset();
        super.init();
        this._addCallbacks();
        this._applyColor(LedManager.color);
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        LedManager.onColorChange.add(this._onColorChange);
        LedManager.onLedChange.add(this._onLedChange);
    }

    private _removeCallbacks(): void {
        LedManager.onColorChange.remove(this._onColorChange);
        LedManager.onLedChange.remove(this._onLedChange);
    }

    private readonly _onColorChange = (color: string): void => {
        this._applyColor(color);
    };

    private readonly _onLedChange = (strip: number, height: number, color: string): void => {
        const led = this._leds[strip]?.[height];
        if (led) this._applyLedColor(led, color);
    };

    private _applyColor(color: string): void {
        for (const strip of this._leds) {
            for (const led of strip) this._applyLedColor(led, color);
        }
    }

    private _applyLedColor(led: HTMLSpanElement, color: string): void {
        led.style.backgroundColor = color;
        led.style.color = color;
    }
}

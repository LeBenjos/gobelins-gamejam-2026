import { HTMLLayerId } from '@/constants/HTMLLayerId';
import type { InputDevice } from '@/constants/InputDevice';
import { ViewId } from '@/constants/ViewId';
import GyroDynamoManager from '@/managers/GyroDynamoManager';
import ThreeCameraManager from '@/managers/threes/ThreeCameraManager';
import TickerManager from '@/managers/TickerManager';
import BoatModel from '@/models/BoatModel';
import GameModel from '@/models/GameModel';
import HornModel from '@/models/HornModel';
import HullModel from '@/models/HullModel';
import LampModel from '@/models/LampModel';
import LighthouseModel from '@/models/LighthouseModel';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import gsap from 'gsap';
import { MathUtils, Vector3 } from 'three';
import markup from './HudHTMLView.html?raw';
import './HudHTMLView.scss';

export default class HudHTMLView extends HTMLViewBase {
    private static readonly _FLASH_SELECTOR: string = '.hud-flash';
    private static readonly _HULL_SELECTOR: string = '.hud-hull';
    private static readonly _CHARGE_SELECTOR: string = '.hud-charge';
    private static readonly _CHARGE_FILL_SELECTOR: string = '.hud-charge-fill';
    private static readonly _HORN_SELECTOR: string = '.hud-horn';
    private static readonly _HORN_FILL_SELECTOR: string = '.hud-horn-fill';
    private static readonly _ALERT_SELECTOR: string = '.hud-alert';
    private static readonly _DISTANCE_SELECTOR: string = '.hud-distance';
    private static readonly _TIMER_SELECTOR: string = '.hud-timer';
    private static readonly _LIGHTHOUSE_LEFT_SELECTOR: string = '.hud-lighthouse-left';
    private static readonly _LIGHTHOUSE_RIGHT_SELECTOR: string = '.hud-lighthouse-right';
    private static readonly _HULL_CELL_TAG_NAME: string = 'span';
    private static readonly _HULL_CELL_CLASS_NAME: string = 'hud-hull-cell';
    private static readonly _LOST_CLASS_NAME: string = 'is-lost';
    private static readonly _LOW_CLASS_NAME: string = 'is-low';
    private static readonly _VISIBLE_CLASS_NAME: string = 'is-visible';
    private static readonly _READY_CLASS_NAME: string = 'is-ready';
    private static readonly _HEATING_CLASS_NAME: string = 'is-heating';
    private static readonly _OVERLOADED_CLASS_NAME: string = 'is-overloaded';
    private static readonly _CALIBRATING_CLASS_NAME: string = 'is-calibrating';
    private static readonly _HEATING_THRESHOLD: number = 0.05;
    private static readonly _LIGHTHOUSE_TOP_PROPERTY: string = '--lighthouse-top';
    private static readonly _LIGHTHOUSE_MIN_TOP: number = 12;
    private static readonly _LIGHTHOUSE_MAX_TOP: number = 88;
    private static readonly _LIGHTHOUSE_TOP_STEPS_PER_PERCENT: number = 2;
    private static readonly _CHARGE_PROPERTY: string = '--charge';
    private static readonly _CHARGE_STEPS: number = 100;
    private static readonly _HORN_PROPERTY: string = '--horn';
    private static readonly _FLASH_OPACITY: number = 0.45;
    private static readonly _FLASH_DURATION: number = 0.6;
    private static readonly _FLASH_EASE: string = 'power2.out';
    private static readonly _DISTANCE_UNIT: string = ' m';
    private static readonly _TENTHS_PER_SECOND: number = 10;
    private static readonly _SECONDS_PER_MINUTE: number = 60;
    private static readonly _SECONDS_DIGITS: number = 2;

    private readonly _flash: HTMLDivElement;
    private readonly _hull: HTMLDivElement;
    private readonly _charge: HTMLDivElement;
    private readonly _chargeFill: HTMLSpanElement;
    private readonly _horn: HTMLDivElement;
    private readonly _hornFill: HTMLSpanElement;
    private readonly _alert: HTMLParagraphElement;
    private readonly _distance: HTMLSpanElement;
    private readonly _timer: HTMLSpanElement;
    private readonly _lighthouseLeft: HTMLParagraphElement;
    private readonly _lighthouseRight: HTMLParagraphElement;
    private readonly _hullCells: HTMLSpanElement[] = [];
    private readonly _lighthouseScreenPosition = new Vector3();
    private _shownDistance = -1;
    private _shownTenths = -1;
    private _shownChargeStep = -1;
    private _isChargeShownLow = false;
    private _isChargeShownHeating = false;
    private _shownHornStep = -1;
    private _isHornShownReady = false;
    private _isAlertShownOverloaded = false;
    private _isAlertShownCalibrating = false;
    private _shownDevice: InputDevice | null = null;
    private _shownLighthouseSide = 0;
    private _shownLighthouseTop = -1;

    constructor() {
        super(ViewId.HTML_HUD, HTMLLayerId.UI_2, DomUtils.CreateElement(markup, HTMLDivElement));
        this._flash = DomUtils.GetElement(this._htmlElement, HudHTMLView._FLASH_SELECTOR, HTMLDivElement);
        this._hull = DomUtils.GetElement(this._htmlElement, HudHTMLView._HULL_SELECTOR, HTMLDivElement);
        this._charge = DomUtils.GetElement(this._htmlElement, HudHTMLView._CHARGE_SELECTOR, HTMLDivElement);
        this._chargeFill = DomUtils.GetElement(this._htmlElement, HudHTMLView._CHARGE_FILL_SELECTOR, HTMLSpanElement);
        this._horn = DomUtils.GetElement(this._htmlElement, HudHTMLView._HORN_SELECTOR, HTMLDivElement);
        this._hornFill = DomUtils.GetElement(this._htmlElement, HudHTMLView._HORN_FILL_SELECTOR, HTMLSpanElement);
        this._alert = DomUtils.GetElement(this._htmlElement, HudHTMLView._ALERT_SELECTOR, HTMLParagraphElement);
        this._distance = DomUtils.GetElement(this._htmlElement, HudHTMLView._DISTANCE_SELECTOR, HTMLSpanElement);
        this._timer = DomUtils.GetElement(this._htmlElement, HudHTMLView._TIMER_SELECTOR, HTMLSpanElement);
        this._lighthouseLeft = DomUtils.GetElement(
            this._htmlElement,
            HudHTMLView._LIGHTHOUSE_LEFT_SELECTOR,
            HTMLParagraphElement
        );
        this._lighthouseRight = DomUtils.GetElement(
            this._htmlElement,
            HudHTMLView._LIGHTHOUSE_RIGHT_SELECTOR,
            HTMLParagraphElement
        );
    }

    public override init(): void {
        this.reset();
        super.init();
        this._generateHullCells();
        this._addCallbacks();
        this._update();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
        gsap.killTweensOf(this._flash);
        this._flash.style.opacity = '0';
        this._shownDistance = -1;
        this._shownTenths = -1;
        this._shownChargeStep = -1;
        this._isChargeShownLow = false;
        this._charge.classList.remove(HudHTMLView._LOW_CLASS_NAME);
        this._isChargeShownHeating = false;
        this._charge.classList.remove(HudHTMLView._HEATING_CLASS_NAME);
        this._shownHornStep = -1;
        this._isHornShownReady = false;
        this._horn.classList.remove(HudHTMLView._READY_CLASS_NAME);
        this._isAlertShownOverloaded = false;
        this._isAlertShownCalibrating = false;
        this._shownDevice = null;
        this._alert.classList.remove(HudHTMLView._OVERLOADED_CLASS_NAME, HudHTMLView._CALIBRATING_CLASS_NAME);
        this._shownLighthouseSide = 0;
        this._shownLighthouseTop = -1;
        this._lighthouseLeft.classList.remove(HudHTMLView._VISIBLE_CLASS_NAME);
        this._lighthouseRight.classList.remove(HudHTMLView._VISIBLE_CLASS_NAME);
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        TickerManager.add(this._update);
        HullModel.onHit.add(this._onHullHit);
    }

    private _removeCallbacks(): void {
        TickerManager.remove(this._update);
        HullModel.onHit.remove(this._onHullHit);
    }

    private _generateHullCells(): void {
        this._hullCells.length = 0;
        this._hull.replaceChildren();
        for (let index = 0; index < HullModel.maxPoints; index++) {
            const cell = document.createElement(HudHTMLView._HULL_CELL_TAG_NAME);
            cell.className = HudHTMLView._HULL_CELL_CLASS_NAME;
            cell.classList.toggle(HudHTMLView._LOST_CLASS_NAME, index >= HullModel.points);
            this._hull.appendChild(cell);
            this._hullCells.push(cell);
        }
    }

    private readonly _onHullHit = (points: number): void => {
        this._hullCells[points]?.classList.add(HudHTMLView._LOST_CLASS_NAME);
        gsap.fromTo(
            this._flash,
            { opacity: HudHTMLView._FLASH_OPACITY },
            { opacity: 0, duration: HudHTMLView._FLASH_DURATION, ease: HudHTMLView._FLASH_EASE, overwrite: true }
        );
    };

    private _updateDistance(): void {
        const distance = Math.max(
            0,
            Math.round(
                Math.hypot(BoatModel.x - LighthouseModel.x, BoatModel.z - LighthouseModel.z) -
                    LighthouseModel.hitboxRadius
            )
        );
        if (distance === this._shownDistance) return;
        this._shownDistance = distance;
        this._distance.textContent = `${distance}${HudHTMLView._DISTANCE_UNIT}`;
    }

    private _updateTimer(): void {
        const tenths = Math.floor(GameModel.elapsedTime * HudHTMLView._TENTHS_PER_SECOND);
        if (tenths === this._shownTenths) return;
        this._shownTenths = tenths;
        const totalSeconds = Math.floor(tenths / HudHTMLView._TENTHS_PER_SECOND);
        const minutes = Math.floor(totalSeconds / HudHTMLView._SECONDS_PER_MINUTE);
        const seconds = String(totalSeconds % HudHTMLView._SECONDS_PER_MINUTE).padStart(
            HudHTMLView._SECONDS_DIGITS,
            '0'
        );
        this._timer.textContent = `${minutes}:${seconds}.${tenths % HudHTMLView._TENTHS_PER_SECOND}`;
    }

    private _updateCharge(): void {
        const step = Math.round(LampModel.charge * HudHTMLView._CHARGE_STEPS);
        if (step !== this._shownChargeStep) {
            this._shownChargeStep = step;
            this._chargeFill.style.setProperty(HudHTMLView._CHARGE_PROPERTY, String(step / HudHTMLView._CHARGE_STEPS));
        }
        if (LampModel.isLowCharge !== this._isChargeShownLow) {
            this._isChargeShownLow = LampModel.isLowCharge;
            this._charge.classList.toggle(HudHTMLView._LOW_CLASS_NAME, this._isChargeShownLow);
        }
        const isHeating = LampModel.overload > HudHTMLView._HEATING_THRESHOLD;
        if (isHeating === this._isChargeShownHeating) return;
        this._isChargeShownHeating = isHeating;
        this._charge.classList.toggle(HudHTMLView._HEATING_CLASS_NAME, isHeating);
    }

    private _updateHorn(): void {
        const step = Math.round(HornModel.readiness * HudHTMLView._CHARGE_STEPS);
        if (step !== this._shownHornStep) {
            this._shownHornStep = step;
            this._hornFill.style.setProperty(HudHTMLView._HORN_PROPERTY, String(step / HudHTMLView._CHARGE_STEPS));
        }
        if (HornModel.isReady === this._isHornShownReady) return;
        this._isHornShownReady = HornModel.isReady;
        this._horn.classList.toggle(HudHTMLView._READY_CLASS_NAME, this._isHornShownReady);
    }

    private _updateAlert(): void {
        const isOverloaded = LampModel.isOverloaded;
        if (isOverloaded) this._updateAlertDevice();
        const isCalibrating = isOverloaded && GyroDynamoManager.isCalibrating;
        if (isOverloaded !== this._isAlertShownOverloaded) {
            this._isAlertShownOverloaded = isOverloaded;
            this._alert.classList.toggle(HudHTMLView._OVERLOADED_CLASS_NAME, isOverloaded);
        }
        if (isCalibrating === this._isAlertShownCalibrating) return;
        this._isAlertShownCalibrating = isCalibrating;
        this._alert.classList.toggle(HudHTMLView._CALIBRATING_CLASS_NAME, isCalibrating);
    }

    private _updateAlertDevice(): void {
        const device = GyroDynamoManager.device;
        if (device === this._shownDevice) return;
        this._shownDevice = device;
        this._alert.dataset.device = device;
    }

    private _updateLighthouse(): void {
        const position = ThreeCameraManager.project(
            this._lighthouseScreenPosition.set(LighthouseModel.x, LighthouseModel.lightHeight, LighthouseModel.z)
        );
        const isBehind = position.z > 1;
        const screenX = isBehind ? -position.x : position.x;
        const side = isBehind || Math.abs(screenX) > 1 ? Math.sign(screenX) : 0;
        if (side !== 0) this._updateLighthouseTop(isBehind ? 0 : position.y);
        if (side === this._shownLighthouseSide) return;
        this._shownLighthouseSide = side;
        this._lighthouseLeft.classList.toggle(HudHTMLView._VISIBLE_CLASS_NAME, side < 0);
        this._lighthouseRight.classList.toggle(HudHTMLView._VISIBLE_CLASS_NAME, side > 0);
    }

    private _updateLighthouseTop(screenY: number): void {
        const steps = HudHTMLView._LIGHTHOUSE_TOP_STEPS_PER_PERCENT;
        const top = MathUtils.clamp(
            Math.round(((1 - screenY) / 2) * 100 * steps) / steps,
            HudHTMLView._LIGHTHOUSE_MIN_TOP,
            HudHTMLView._LIGHTHOUSE_MAX_TOP
        );
        if (top === this._shownLighthouseTop) return;
        this._shownLighthouseTop = top;
        this._htmlElement.style.setProperty(HudHTMLView._LIGHTHOUSE_TOP_PROPERTY, String(top));
    }

    private readonly _update = (): void => {
        this._updateLighthouse();
        this._updateDistance();
        this._updateTimer();
        this._updateCharge();
        this._updateHorn();
        this._updateAlert();
    };
}

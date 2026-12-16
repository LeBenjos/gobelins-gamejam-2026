import { GameState } from '@/constants/GameState';
import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { IconId } from '@/constants/IconId';
import type { InputDevice } from '@/constants/InputDevice';
import { ViewId } from '@/constants/ViewId';
import GyroDynamoManager from '@/managers/GyroDynamoManager';
import TickerManager from '@/managers/TickerManager';
import GameModel from '@/models/GameModel';
import HornModel from '@/models/HornModel';
import HullModel from '@/models/HullModel';
import LampModel from '@/models/LampModel';
import StormModel from '@/models/StormModel';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import IconHTMLComponent from '@/views/htmls/components/IconHTMLComponent';
import { DomUtils } from '@benjos/cookware';
import gsap from 'gsap';
import markup from './HudHTMLView.html?raw';
import './HudHTMLView.scss';

export default class HudHTMLView extends HTMLViewBase {
    private static readonly _FLASH_SELECTOR: string = '.hud-flash';
    private static readonly _HULL_SELECTOR: string = '.hud-hull';
    private static readonly _HULL_CELLS_SELECTOR: string = '.hud-hull-cells';
    private static readonly _STORM_SELECTOR: string = '.hud-storm';
    private static readonly _STORM_TIME_SELECTOR: string = '.hud-storm-time';
    private static readonly _LAMP_SELECTOR: string = '.hud-lamp';
    private static readonly _LAMP_FILL_SELECTOR: string = '.hud-lamp-fill';
    private static readonly _ALERT_SELECTOR: string = '.hud-alert';
    private static readonly _HORN_SELECTOR: string = '.hud-horn';
    private static readonly _SAILING_CLASS_NAME: string = 'is-sailing';
    private static readonly _CRITICAL_CLASS_NAME: string = 'is-critical';
    private static readonly _RUNNING_OUT_CLASS_NAME: string = 'is-running-out';
    private static readonly _LOW_CLASS_NAME: string = 'is-low';
    private static readonly _HEATING_CLASS_NAME: string = 'is-heating';
    private static readonly _OVERLOADED_CLASS_NAME: string = 'is-overloaded';
    private static readonly _CALIBRATING_CLASS_NAME: string = 'is-calibrating';
    private static readonly _READY_CLASS_NAME: string = 'is-ready';
    private static readonly _HEATING_THRESHOLD: number = 0.05;
    private static readonly _CHARGE_PROPERTY: string = '--charge';
    private static readonly _CHARGE_STEPS: number = 100;
    private static readonly _READINESS_PROPERTY: string = '--readiness';
    private static readonly _READINESS_STEPS: number = 300;
    private static readonly _FLASH_OPACITY: number = 0.45;
    private static readonly _FLASH_DURATION: number = 0.6;
    private static readonly _FLASH_EASE: string = 'power2.out';
    private static readonly _SECONDS_PER_MINUTE: number = 60;
    private static readonly _SECONDS_DIGITS: number = 2;

    private readonly _flash: HTMLDivElement;
    private readonly _hull: HTMLDivElement;
    private readonly _hullCells: HTMLDivElement;
    private readonly _storm: HTMLDivElement;
    private readonly _stormTime: HTMLParagraphElement;
    private readonly _lamp: HTMLDivElement;
    private readonly _lampFill: HTMLSpanElement;
    private readonly _alert: HTMLParagraphElement;
    private readonly _horn: HTMLDivElement;
    private readonly _cells: IconHTMLComponent[] = [];
    private _isShownSailing = false;
    private _shownHullPoints = -1;
    private _isHullShownCritical = false;
    private _shownSeconds = -1;
    private _isStormShownRunningOut = false;
    private _shownChargeStep = -1;
    private _isChargeShownLow = false;
    private _isChargeShownHeating = false;
    private _isAlertShownOverloaded = false;
    private _isAlertShownCalibrating = false;
    private _shownDevice: InputDevice | null = null;
    private _shownReadinessStep = -1;
    private _isHornShownReady = false;

    constructor() {
        super(ViewId.HTML_HUD, HTMLLayerId.UI_1, DomUtils.CreateElement(markup, HTMLDivElement));
        this._flash = DomUtils.GetElement(this._htmlElement, HudHTMLView._FLASH_SELECTOR, HTMLDivElement);
        this._hull = DomUtils.GetElement(this._htmlElement, HudHTMLView._HULL_SELECTOR, HTMLDivElement);
        this._hullCells = DomUtils.GetElement(this._htmlElement, HudHTMLView._HULL_CELLS_SELECTOR, HTMLDivElement);
        this._storm = DomUtils.GetElement(this._htmlElement, HudHTMLView._STORM_SELECTOR, HTMLDivElement);
        this._stormTime = DomUtils.GetElement(
            this._htmlElement,
            HudHTMLView._STORM_TIME_SELECTOR,
            HTMLParagraphElement
        );
        this._lamp = DomUtils.GetElement(this._htmlElement, HudHTMLView._LAMP_SELECTOR, HTMLDivElement);
        this._lampFill = DomUtils.GetElement(this._htmlElement, HudHTMLView._LAMP_FILL_SELECTOR, HTMLSpanElement);
        this._alert = DomUtils.GetElement(this._htmlElement, HudHTMLView._ALERT_SELECTOR, HTMLParagraphElement);
        this._horn = DomUtils.GetElement(this._htmlElement, HudHTMLView._HORN_SELECTOR, HTMLDivElement);
    }

    public override init(): void {
        this.reset();
        super.init();
        this._generateCells();
        this._addCallbacks();
        this._update();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
        gsap.killTweensOf(this._flash);
        this._flash.style.opacity = '0';
        this._isShownSailing = false;
        this._htmlElement.classList.remove(HudHTMLView._SAILING_CLASS_NAME);
        this._shownHullPoints = -1;
        this._isHullShownCritical = false;
        this._hull.classList.remove(HudHTMLView._CRITICAL_CLASS_NAME);
        this._shownSeconds = -1;
        this._isStormShownRunningOut = false;
        this._storm.classList.remove(HudHTMLView._RUNNING_OUT_CLASS_NAME);
        this._shownChargeStep = -1;
        this._isChargeShownLow = false;
        this._isChargeShownHeating = false;
        this._lamp.classList.remove(HudHTMLView._LOW_CLASS_NAME, HudHTMLView._HEATING_CLASS_NAME);
        this._isAlertShownOverloaded = false;
        this._isAlertShownCalibrating = false;
        this._shownDevice = null;
        this._alert.classList.remove(HudHTMLView._OVERLOADED_CLASS_NAME, HudHTMLView._CALIBRATING_CLASS_NAME);
        this._shownReadinessStep = -1;
        this._isHornShownReady = false;
        this._horn.classList.remove(HudHTMLView._READY_CLASS_NAME);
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

    private _generateCells(): void {
        this._cells.length = 0;
        this._hullCells.replaceChildren();
        for (let index = 0; index < HullModel.maxPoints; index++) {
            const cell = IconHTMLComponent.Create(IconId.CELL_FILL);
            this._hullCells.appendChild(cell.htmlElement);
            this._cells.push(cell);
        }
    }

    private readonly _onHullHit = (): void => {
        gsap.fromTo(
            this._flash,
            { opacity: HudHTMLView._FLASH_OPACITY },
            { opacity: 0, duration: HudHTMLView._FLASH_DURATION, ease: HudHTMLView._FLASH_EASE, overwrite: true }
        );
    };

    private _updateSailing(): void {
        const isSailing = GameModel.state === GameState.SAILING;
        if (isSailing === this._isShownSailing) return;
        this._isShownSailing = isSailing;
        this._htmlElement.classList.toggle(HudHTMLView._SAILING_CLASS_NAME, isSailing);
    }

    private _updateHull(): void {
        const points = HullModel.points;
        const isCritical = HullModel.isCritical;
        if (points === this._shownHullPoints && isCritical === this._isHullShownCritical) return;
        this._shownHullPoints = points;
        this._isHullShownCritical = isCritical;
        this._hull.classList.toggle(HudHTMLView._CRITICAL_CLASS_NAME, isCritical);
        const fillIconId = isCritical ? IconId.CELL_FILL_DYING : IconId.CELL_FILL;
        for (let index = 0; index < this._cells.length; index++) {
            this._cells[index]?.setIconId(index < points ? fillIconId : IconId.CELL_EMPTY);
        }
    }

    private _updateStorm(): void {
        const seconds = Math.ceil(StormModel.remainingTime);
        if (seconds !== this._shownSeconds) {
            this._shownSeconds = seconds;
            const minutes = Math.floor(seconds / HudHTMLView._SECONDS_PER_MINUTE);
            const remainder = String(seconds % HudHTMLView._SECONDS_PER_MINUTE).padStart(
                HudHTMLView._SECONDS_DIGITS,
                '0'
            );
            this._stormTime.textContent = `${minutes}:${remainder}`;
        }
        const isRunningOut = StormModel.isRunningOut;
        if (isRunningOut === this._isStormShownRunningOut) return;
        this._isStormShownRunningOut = isRunningOut;
        this._storm.classList.toggle(HudHTMLView._RUNNING_OUT_CLASS_NAME, isRunningOut);
    }

    private _updateLamp(): void {
        const step = Math.round(LampModel.charge * HudHTMLView._CHARGE_STEPS);
        if (step !== this._shownChargeStep) {
            this._shownChargeStep = step;
            this._lampFill.style.setProperty(HudHTMLView._CHARGE_PROPERTY, String(step / HudHTMLView._CHARGE_STEPS));
        }
        if (LampModel.isLowCharge !== this._isChargeShownLow) {
            this._isChargeShownLow = LampModel.isLowCharge;
            this._lamp.classList.toggle(HudHTMLView._LOW_CLASS_NAME, this._isChargeShownLow);
        }
        const isHeating = LampModel.overload > HudHTMLView._HEATING_THRESHOLD;
        if (isHeating === this._isChargeShownHeating) return;
        this._isChargeShownHeating = isHeating;
        this._lamp.classList.toggle(HudHTMLView._HEATING_CLASS_NAME, isHeating);
    }

    private _updateAlert(): void {
        const isOverloaded = LampModel.isOverloaded;
        if (isOverloaded !== this._isAlertShownOverloaded) {
            this._isAlertShownOverloaded = isOverloaded;
            this._alert.classList.toggle(HudHTMLView._OVERLOADED_CLASS_NAME, isOverloaded);
        }
        if (!isOverloaded) return;
        this._updateAlertDevice();
        const isCalibrating = LampModel.isRecalibrating;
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

    private _updateHorn(): void {
        const step = Math.round(HornModel.readiness * HudHTMLView._READINESS_STEPS);
        if (step !== this._shownReadinessStep) {
            this._shownReadinessStep = step;
            this._horn.style.setProperty(HudHTMLView._READINESS_PROPERTY, String(step / HudHTMLView._READINESS_STEPS));
        }
        const isReady = HornModel.isReady;
        if (isReady === this._isHornShownReady) return;
        this._isHornShownReady = isReady;
        this._horn.classList.toggle(HudHTMLView._READY_CLASS_NAME, isReady);
    }

    private readonly _update = (): void => {
        this._updateSailing();
        this._updateHull();
        this._updateStorm();
        this._updateLamp();
        this._updateAlert();
        this._updateHorn();
    };
}

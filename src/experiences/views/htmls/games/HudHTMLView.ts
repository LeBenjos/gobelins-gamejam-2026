import { GameState } from '@/constants/GameState';
import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { IconId } from '@/constants/IconId';
import { ViewId } from '@/constants/ViewId';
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
    private static readonly _NOTE_SELECTOR: string = '.hud-note';
    private static readonly _HORN_SELECTOR: string = '.hud-horn';
    private static readonly _HORN_CONE_SELECTOR: string = '.hud-horn-cone';
    private static readonly _SAILING_CLASS_NAME: string = 'is-sailing';
    private static readonly _CRITICAL_CLASS_NAME: string = 'is-critical';
    private static readonly _RUNNING_OUT_CLASS_NAME: string = 'is-running-out';
    private static readonly _LOW_CLASS_NAME: string = 'is-low';
    private static readonly _HEATING_CLASS_NAME: string = 'is-heating';
    private static readonly _SHOWN_CLASS_NAME: string = 'is-shown';
    private static readonly _HIDDEN_CLASS_NAME: string = 'is-hidden';
    private static readonly _CALIBRATING_CLASS_NAME: string = 'is-calibrating';
    private static readonly _READY_CLASS_NAME: string = 'is-ready';
    private static readonly _HEATING_THRESHOLD: number = 0.05;
    private static readonly _CHARGE_PROPERTY: string = '--charge';
    private static readonly _CHARGE_STEPS: number = 100;
    private static readonly _READINESS_PROPERTY: string = '--readiness';
    private static readonly _READINESS_STEPS: number = 300;
    private static readonly _CONE_TURN_PROPERTY: string = '--cone-turn';
    private static readonly _FLASH_OPACITY: number = 0.45;
    private static readonly _FLASH_DURATION: number = 0.6;
    private static readonly _FLASH_EASE: string = 'power2.out';
    private static readonly _SHARD_CLASS_NAME: string = 'hud-hull-shard';
    private static readonly _SHARD_INDEX_PROPERTY: string = '--index';
    private static readonly _SHARD_FLASH_FILTER: string = 'brightness(3)';
    private static readonly _SHARD_REST_FILTER: string = 'brightness(1)';
    private static readonly _SHARD_POP_SCALE: number = 1.35;
    private static readonly _SHARD_POP_DURATION: number = 0.08;
    private static readonly _SHARD_FALL_DISTANCE: number = 1.4;
    private static readonly _SHARD_FALL_TILT: number = 35;
    private static readonly _SHARD_FALL_SCALE: number = 0.55;
    private static readonly _SHARD_FALL_DURATION: number = 0.6;
    private static readonly _EMPTY_CELL_START_SCALE: number = 0.5;
    private static readonly _EMPTY_CELL_DURATION: number = 0.45;
    private static readonly _EMPTY_CELL_EASE: string = 'back.out(2.5)';
    private static readonly _FLINCH_SCALE: number = 0.8;
    private static readonly _FLINCH_DURATION: number = 0.5;
    private static readonly _FLINCH_STAGGER: number = 0.05;
    private static readonly _FLINCH_EASE: string = 'back.out(3)';
    private static readonly _SHAKE_STEPS: readonly number[] = [0, -1, 0.8, -0.55, 0.3, -0.1, 0];
    private static readonly _SHAKE_DISTANCE: number = 0.25;
    private static readonly _SHAKE_ROTATION: number = 2;
    private static readonly _SHAKE_DURATION: number = 0.45;
    private static readonly _SHAKE_EASE: string = 'sine.inOut';
    private static readonly _SECONDS_PER_MINUTE: number = 60;
    private static readonly _SECONDS_DIGITS: number = 2;

    private readonly _flash: HTMLDivElement;
    private readonly _hull: HTMLDivElement;
    private readonly _hullCells: HTMLDivElement;
    private readonly _storm: HTMLDivElement;
    private readonly _stormTime: HTMLParagraphElement;
    private readonly _lamp: HTMLDivElement;
    private readonly _lampFill: HTMLSpanElement;
    private readonly _note: HTMLDivElement;
    private readonly _horn: HTMLDivElement;
    private readonly _hornCone: SVGPathElement;
    private readonly _cells: IconHTMLComponent[] = [];
    private readonly _shards: IconHTMLComponent[] = [];
    private _isShownSailing = false;
    private _shownHullPoints = -1;
    private _isHullShownCritical = false;
    private _shownSeconds = -1;
    private _isStormShownRunningOut = false;
    private _shownChargeStep = -1;
    private _isChargeShownLow = false;
    private _isChargeShownHeating = false;
    private _isNoteShown = false;
    private _isNoteShownCalibrating = false;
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
        this._note = DomUtils.GetElement(this._htmlElement, HudHTMLView._NOTE_SELECTOR, HTMLDivElement);
        this._horn = DomUtils.GetElement(this._htmlElement, HudHTMLView._HORN_SELECTOR, HTMLDivElement);
        this._hornCone = DomUtils.GetElement(this._htmlElement, HudHTMLView._HORN_CONE_SELECTOR, SVGPathElement);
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
        gsap.killTweensOf(this._hull);
        gsap.set(this._hull, { clearProps: 'transform' });
        for (const icon of [...this._cells, ...this._shards]) gsap.killTweensOf(icon.htmlElement);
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
        this._isNoteShown = false;
        this._isNoteShownCalibrating = false;
        this._note.classList.remove(
            HudHTMLView._SHOWN_CLASS_NAME,
            HudHTMLView._HIDDEN_CLASS_NAME,
            HudHTMLView._CALIBRATING_CLASS_NAME
        );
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
        this._shards.length = 0;
        this._hullCells.replaceChildren();
        for (let index = 0; index < HullModel.maxPoints; index++) {
            const cell = IconHTMLComponent.Create(IconId.CELL_FILL);
            this._hullCells.appendChild(cell.htmlElement);
            this._cells.push(cell);
            const shard = IconHTMLComponent.Create(IconId.CELL_FILL);
            shard.htmlElement.classList.add(HudHTMLView._SHARD_CLASS_NAME);
            shard.htmlElement.style.setProperty(HudHTMLView._SHARD_INDEX_PROPERTY, String(index));
            this._hullCells.appendChild(shard.htmlElement);
            this._shards.push(shard);
        }
    }

    private readonly _onHullHit = (points: number): void => {
        gsap.fromTo(
            this._flash,
            { opacity: HudHTMLView._FLASH_OPACITY },
            { opacity: 0, duration: HudHTMLView._FLASH_DURATION, ease: HudHTMLView._FLASH_EASE, overwrite: true }
        );
        this._shakeHull();
        this._flinchCells(points);
        this._breakCell(points);
    };

    private _shakeHull(): void {
        const distance = this._hullCells.offsetHeight * HudHTMLView._SHAKE_DISTANCE;
        gsap.to(this._hull, {
            keyframes: {
                x: HudHTMLView._SHAKE_STEPS.map((step) => step * distance),
                rotation: HudHTMLView._SHAKE_STEPS.map((step) => step * HudHTMLView._SHAKE_ROTATION),
                easeEach: HudHTMLView._SHAKE_EASE,
            },
            duration: HudHTMLView._SHAKE_DURATION,
            overwrite: true,
        });
    }

    private _flinchCells(points: number): void {
        if (points <= 0) return;
        gsap.fromTo(
            this._cells.slice(0, points).map((cell) => cell.htmlElement),
            { scale: HudHTMLView._FLINCH_SCALE },
            {
                scale: 1,
                duration: HudHTMLView._FLINCH_DURATION,
                ease: HudHTMLView._FLINCH_EASE,
                stagger: { each: HudHTMLView._FLINCH_STAGGER, from: 'end' },
                overwrite: 'auto',
            }
        );
    }

    private _breakCell(index: number): void {
        const cell = this._cells[index];
        const shard = this._shards[index];
        if (!cell || !shard) return;
        shard.setIconId(cell.iconId);
        const tilt = (Math.random() < 0.5 ? -1 : 1) * HudHTMLView._SHARD_FALL_TILT;
        gsap.timeline()
            .fromTo(
                shard.htmlElement,
                { opacity: 1, scale: 1, y: 0, rotation: 0, filter: HudHTMLView._SHARD_FLASH_FILTER },
                { scale: HudHTMLView._SHARD_POP_SCALE, duration: HudHTMLView._SHARD_POP_DURATION, ease: 'power2.out' }
            )
            .to(shard.htmlElement, {
                y: cell.htmlElement.offsetHeight * HudHTMLView._SHARD_FALL_DISTANCE,
                rotation: tilt,
                scale: HudHTMLView._SHARD_FALL_SCALE,
                opacity: 0,
                filter: HudHTMLView._SHARD_REST_FILTER,
                duration: HudHTMLView._SHARD_FALL_DURATION,
                ease: 'power2.in',
            });
        gsap.fromTo(
            cell.htmlElement,
            { scale: HudHTMLView._EMPTY_CELL_START_SCALE },
            {
                scale: 1,
                duration: HudHTMLView._EMPTY_CELL_DURATION,
                delay: HudHTMLView._SHARD_POP_DURATION,
                ease: HudHTMLView._EMPTY_CELL_EASE,
                overwrite: 'auto',
            }
        );
    }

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

    private _updateOverload(): void {
        const isNoteShown = LampModel.isOverloaded;
        if (isNoteShown !== this._isNoteShown) {
            this._isNoteShown = isNoteShown;
            this._note.classList.toggle(HudHTMLView._SHOWN_CLASS_NAME, isNoteShown);
            this._note.classList.toggle(HudHTMLView._HIDDEN_CLASS_NAME, !isNoteShown);
        }
        if (!isNoteShown) return;
        const isCalibrating = LampModel.isRecalibrating;
        if (isCalibrating === this._isNoteShownCalibrating) return;
        this._isNoteShownCalibrating = isCalibrating;
        this._note.classList.toggle(HudHTMLView._CALIBRATING_CLASS_NAME, isCalibrating);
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
        if (!isReady) this._horn.style.setProperty(HudHTMLView._CONE_TURN_PROPERTY, String(this._readConeTurn()));
        this._horn.classList.toggle(HudHTMLView._READY_CLASS_NAME, isReady);
    }

    private _readConeTurn(): number {
        const [sweep] = this._hornCone.getAnimations();
        return sweep?.effect?.getComputedTiming().progress ?? 0;
    }

    private readonly _update = (): void => {
        this._updateSailing();
        this._updateHull();
        this._updateStorm();
        this._updateLamp();
        this._updateOverload();
        this._updateHorn();
    };
}

import { DebugSectionId } from '@/constants/DebugSectionId';
import { HTMLLayerId } from '@/constants/HTMLLayerId';
import type { InputDevice } from '@/constants/InputDevice';
import { ViewId } from '@/constants/ViewId';
import DebugManager from '@/managers/DebugManager';
import GyroDynamoManager from '@/managers/GyroDynamoManager';
import TickerManager from '@/managers/TickerManager';
import GameModel from '@/models/GameModel';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import ScreenStyle from '@/views/htmls/bases/ScreenStyle';
import { DomUtils } from '@benjos/cookware';
import markup from './CalibrationHTMLView.html?raw';
import './CalibrationHTMLView.scss';

export default class CalibrationHTMLView extends HTMLViewBase {
    private static readonly _CALIBRATING_CLASS_NAME: string = 'is-calibrating';
    private static readonly _FAILED_CLASS_NAME: string = 'is-failed';
    private static readonly _FOLDER_TITLE: string = 'Screen';
    private static readonly _DEFAULT_PARAMS = {
        calibrationBackdropStrength: 0.85,
        calibrationTitleSize: 3.25,
        calibrationTextSize: 0.85,
        calibrationBackdropHeight: 45,
        calibrationGap: 0.75,
        calibrationBottomMargin: 10,
    };
    private static readonly _DETAIL_KEYS: (keyof typeof CalibrationHTMLView._DEFAULT_PARAMS)[] = [
        'calibrationBackdropHeight',
        'calibrationGap',
        'calibrationBottomMargin',
    ];

    private readonly _style: ScreenStyle<typeof CalibrationHTMLView._DEFAULT_PARAMS>;
    private _shownDevice: InputDevice | null = null;
    private _isShownCalibrating = false;
    private _isShownFailed = false;

    constructor() {
        super(ViewId.HTML_CALIBRATION, HTMLLayerId.UI_2, DomUtils.CreateElement(markup, HTMLDivElement));
        this._style = this._generateStyle();
        if (DebugManager.isActive) this._setupDebug();
    }

    private _generateStyle(): ScreenStyle<typeof CalibrationHTMLView._DEFAULT_PARAMS> {
        return new ScreenStyle(this._htmlElement, CalibrationHTMLView._DEFAULT_PARAMS, {
            calibrationBackdropStrength: { min: 0, max: 1, step: 0.01 },
            calibrationTitleSize: { min: 1, max: 8, step: 0.05 },
            calibrationTextSize: { min: 0.5, max: 3, step: 0.05 },
            calibrationBackdropHeight: { min: 0, max: 100, step: 1 },
            calibrationGap: { min: 0, max: 4, step: 0.05 },
            calibrationBottomMargin: { min: 0, max: 40, step: 0.5 },
        });
    }

    public override init(): void {
        this.reset();
        super.init();
        this._addCallbacks();
        this._update();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
        this._shownDevice = null;
        this._isShownCalibrating = false;
        this._isShownFailed = false;
        this._htmlElement.classList.remove(
            CalibrationHTMLView._CALIBRATING_CLASS_NAME,
            CalibrationHTMLView._FAILED_CLASS_NAME
        );
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        TickerManager.add(this._update);
    }

    private _removeCallbacks(): void {
        TickerManager.remove(this._update);
    }

    private _updateDevice(): void {
        const device = GyroDynamoManager.device;
        if (device === this._shownDevice) return;
        this._shownDevice = device;
        this._htmlElement.dataset.device = device;
    }

    private _updateCalibrating(): void {
        const isCalibrating = GameModel.isCalibrating;
        if (isCalibrating === this._isShownCalibrating) return;
        this._isShownCalibrating = isCalibrating;
        this._htmlElement.classList.toggle(CalibrationHTMLView._CALIBRATING_CLASS_NAME, isCalibrating);
    }

    private _updateFailed(): void {
        const isFailed = GameModel.hasCalibrationFailed;
        if (isFailed === this._isShownFailed) return;
        this._isShownFailed = isFailed;
        this._htmlElement.classList.toggle(CalibrationHTMLView._FAILED_CLASS_NAME, isFailed);
    }

    private readonly _update = (): void => {
        this._updateDevice();
        this._updateCalibrating();
        this._updateFailed();
    };

    private _setupDebug(): void {
        const folder = DebugManager.getSectionFolder(DebugSectionId.CALIBRATION, CalibrationHTMLView._FOLDER_TITLE);
        this._style.setupDebug(folder, CalibrationHTMLView._DETAIL_KEYS);
    }
}

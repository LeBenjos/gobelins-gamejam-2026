import { HTMLLayerId } from '@/constants/HTMLLayerId';
import type { InputDevice } from '@/constants/InputDevice';
import { ViewId } from '@/constants/ViewId';
import GyroDynamoManager from '@/managers/GyroDynamoManager';
import TickerManager from '@/managers/TickerManager';
import GameModel from '@/models/GameModel';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import markup from './CalibrationHTMLView.html?raw';
import './CalibrationHTMLView.scss';

export default class CalibrationHTMLView extends HTMLViewBase {
    private static readonly _CALIBRATING_CLASS_NAME: string = 'is-calibrating';
    private static readonly _FAILED_CLASS_NAME: string = 'is-failed';

    private _shownDevice: InputDevice | null = null;
    private _isShownCalibrating = false;
    private _isShownFailed = false;

    constructor() {
        super(ViewId.HTML_CALIBRATION, HTMLLayerId.UI_2, DomUtils.CreateElement(markup, HTMLDivElement));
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
        const isCalibrating = GyroDynamoManager.isCalibrating;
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
}

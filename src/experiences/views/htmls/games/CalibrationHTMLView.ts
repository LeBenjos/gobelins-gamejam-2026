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

    private _shownDevice: InputDevice | null = null;
    private _isShownCalibrating = false;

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
        this._htmlElement.classList.remove(CalibrationHTMLView._CALIBRATING_CLASS_NAME);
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

    private readonly _update = (): void => {
        this._updateDevice();
        this._updateCalibrating();
    };
}

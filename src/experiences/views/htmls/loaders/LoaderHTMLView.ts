import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import LoaderManager from '@/managers/LoaderManager';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import './LoaderHTMLView.scss';

export default class LoaderHTMLView extends HTMLViewBase {
    private static readonly _SCREEN_SELECTOR: string = '#loading-screen';
    private static readonly _JOURNEY_SELECTOR: string = '.loading-journey';
    private static readonly _CRANK_SELECTOR: string = '.loading-crank';
    private static readonly _LINE_SELECTOR: string = '.loading-line';
    private static readonly _PERCENT_SELECTOR: string = '.loading-percent';
    private static readonly _ERROR_SELECTOR: string = '.loading-error';
    private static readonly _PROGRESS_PROPERTY: string = '--loading-progress';
    private static readonly _PERCENT_SUFFIX: string = ' %';
    private static readonly _MIN_STEP_DURATION_MS: number = 1800;

    private readonly _journey: HTMLDivElement;
    private readonly _crank: HTMLVideoElement;
    private readonly _percent: HTMLParagraphElement;
    private readonly _loadingError: HTMLParagraphElement;
    private readonly _stepCount: number;
    private _shownStep = -1;
    private _stepTime = 0;
    private _shownPercent = -1;

    constructor() {
        super(
            ViewId.HTML_LOADER,
            HTMLLayerId.LOADER,
            DomUtils.GetElement(DomUtils.GetLoader(), LoaderHTMLView._SCREEN_SELECTOR, HTMLDivElement)
        );
        this._journey = DomUtils.GetElement(this._htmlElement, LoaderHTMLView._JOURNEY_SELECTOR, HTMLDivElement);
        this._crank = DomUtils.GetElement(this._htmlElement, LoaderHTMLView._CRANK_SELECTOR, HTMLVideoElement);
        this._percent = DomUtils.GetElement(this._htmlElement, LoaderHTMLView._PERCENT_SELECTOR, HTMLParagraphElement);
        this._loadingError = DomUtils.GetElement(
            this._htmlElement,
            LoaderHTMLView._ERROR_SELECTOR,
            HTMLParagraphElement
        );
        this._stepCount = this._htmlElement.querySelectorAll(LoaderHTMLView._LINE_SELECTOR).length;
    }

    public override init(): void {
        this.reset();
        super.init();
        this._addCallbacks();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        LoaderManager.onProgress.add(this._onProgress);
        LoaderManager.addShowTransition(this._showTransition);
        LoaderManager.addHideTransition(this._hideTransition);
        LoaderManager.onError.add(this._onError);
    }

    private _removeCallbacks(): void {
        LoaderManager.onProgress.remove(this._onProgress);
        LoaderManager.removeShowTransition(this._showTransition);
        LoaderManager.removeHideTransition(this._hideTransition);
        LoaderManager.onError.remove(this._onError);
    }

    private readonly _showTransition = async (): Promise<void> => {
        this._showStep(0, performance.now());
        this._renderProgress(0);
        void this._crank.play();
        await this.show();
    };

    private readonly _onProgress = (): void => {
        this._renderProgress(LoaderManager.progress);
    };

    private readonly _hideTransition = async (): Promise<void> => {
        this._renderProgress(1);
        await this.hide();
        this._crank.pause();
    };

    private _renderProgress(progress: number): void {
        this._htmlElement.style.setProperty(LoaderHTMLView._PROGRESS_PROPERTY, progress.toString());
        this._advanceStep(Math.min(Math.floor(progress * this._stepCount), this._stepCount - 1));
        this._renderPercent(Math.round(progress * 100));
    }

    private _advanceStep(targetStep: number): void {
        if (targetStep <= this._shownStep) return;
        const time = performance.now();
        if (time - this._stepTime < LoaderHTMLView._MIN_STEP_DURATION_MS) return;
        this._showStep(this._shownStep + 1, time);
    }

    private _showStep(step: number, time: number): void {
        this._shownStep = step;
        this._stepTime = time;
        this._htmlElement.dataset.step = step.toString();
    }

    private _renderPercent(percent: number): void {
        if (percent === this._shownPercent) return;
        this._shownPercent = percent;
        this._percent.textContent = `${percent}${LoaderHTMLView._PERCENT_SUFFIX}`;
    }

    private readonly _onError = (): void => {
        this._journey.hidden = true;
        this._loadingError.hidden = false;
    };
}

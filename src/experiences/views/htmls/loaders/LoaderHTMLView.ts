import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import LoaderManager from '@/managers/LoaderManager';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import './LoaderHTMLView.scss';

export default class LoaderHTMLView extends HTMLViewBase {
    private static readonly _SCREEN_SELECTOR: string = '#loading-screen';
    private static readonly _PROGRESS_SELECTOR: string = '.loading-progress';
    private static readonly _NUMBER_SELECTOR: string = '.loading-number';
    private static readonly _BAR_SELECTOR: string = '.loading-bar';
    private static readonly _ERROR_SELECTOR: string = '.loading-error';
    private static readonly _BAR_ENDED_CLASS_NAME: string = 'ended';
    private static readonly _BAR_PROGRESS_PROPERTY: string = '--loading-progress';

    private readonly _loadingBar: HTMLDivElement;
    private readonly _loadingProgress: HTMLDivElement;
    private readonly _loadingNumber: HTMLSpanElement;
    private readonly _loadingError: HTMLParagraphElement;

    constructor() {
        super(
            ViewId.HTML_LOADER,
            HTMLLayerId.LOADER,
            DomUtils.GetElement(DomUtils.GetLoader(), LoaderHTMLView._SCREEN_SELECTOR, HTMLDivElement)
        );
        this._loadingProgress = DomUtils.GetElement(
            this._htmlElement,
            LoaderHTMLView._PROGRESS_SELECTOR,
            HTMLDivElement
        );
        this._loadingNumber = DomUtils.GetElement(
            this._loadingProgress,
            LoaderHTMLView._NUMBER_SELECTOR,
            HTMLSpanElement
        );
        this._loadingBar = DomUtils.GetElement(this._htmlElement, LoaderHTMLView._BAR_SELECTOR, HTMLDivElement);
        this._loadingError = DomUtils.GetElement(
            this._htmlElement,
            LoaderHTMLView._ERROR_SELECTOR,
            HTMLParagraphElement
        );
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
        this._loadingBar.classList.remove(LoaderHTMLView._BAR_ENDED_CLASS_NAME);
        this._renderProgress(0);
        await this.show();
    };

    private readonly _onProgress = (): void => {
        this._renderProgress(LoaderManager.progress);
    };

    private readonly _hideTransition = async (): Promise<void> => {
        this._renderProgress(1);
        this._loadingBar.classList.add(LoaderHTMLView._BAR_ENDED_CLASS_NAME);
        await this.hide();
    };

    private _renderProgress(progress: number): void {
        this._loadingBar.style.setProperty(LoaderHTMLView._BAR_PROGRESS_PROPERTY, progress.toString());
        this._loadingNumber.textContent = Math.round(progress * 100).toString();
    }

    private readonly _onError = (): void => {
        this._loadingProgress.hidden = true;
        this._loadingBar.hidden = true;
        this._loadingError.hidden = false;
    };
}

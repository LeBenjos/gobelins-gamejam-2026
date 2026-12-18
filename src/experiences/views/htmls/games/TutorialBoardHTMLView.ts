import { HTMLLayerId } from '@/constants/HTMLLayerId';
import type { TutorialPageId } from '@/constants/TutorialPageId';
import { ViewId } from '@/constants/ViewId';
import TutorialModel from '@/models/TutorialModel';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import markup from './TutorialBoardHTMLView.html?raw';
import './TutorialBoardHTMLView.scss';

export default class TutorialBoardHTMLView extends HTMLViewBase {
    constructor() {
        super(ViewId.HTML_TUTORIAL_BOARD, HTMLLayerId.UI_2, DomUtils.CreateElement(markup, HTMLDivElement));
    }

    public override init(): void {
        this.reset();
        super.init();
        this._showPage(TutorialModel.page);
        this._addCallbacks();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        TutorialModel.onPageChange.add(this._onPageChange);
    }

    private _removeCallbacks(): void {
        TutorialModel.onPageChange.remove(this._onPageChange);
    }

    private readonly _onPageChange = (page: TutorialPageId): void => {
        this._showPage(page);
    };

    private _showPage(page: TutorialPageId): void {
        this._htmlElement.dataset.page = page;
    }
}

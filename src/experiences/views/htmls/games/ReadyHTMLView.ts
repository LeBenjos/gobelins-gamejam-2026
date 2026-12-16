import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import GameManager from '@/managers/GameManager';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import markup from './ReadyHTMLView.html?raw';
import './ReadyHTMLView.scss';

export default class ReadyHTMLView extends HTMLViewBase {
    private static readonly _DURATION_PROPERTY: string = '--ready-duration';

    constructor() {
        super(ViewId.HTML_READY, HTMLLayerId.UI_2, DomUtils.CreateElement(markup, HTMLDivElement));
    }

    public override init(): void {
        this.reset();
        super.init();
        this._htmlElement.style.setProperty(ReadyHTMLView._DURATION_PROPERTY, `${GameManager.readyDuration}s`);
    }
}

import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import markup from './MenuHTMLView.html?raw';
import './MenuHTMLView.scss';

export default class MenuHTMLView extends HTMLViewBase {
    constructor() {
        super(ViewId.HTML_MENU, HTMLLayerId.UI_2, DomUtils.CreateElement(markup, HTMLDivElement));
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
    }
}

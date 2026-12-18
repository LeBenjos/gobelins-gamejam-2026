import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { AssetUtils, DomUtils } from '@benjos/cookware';
import markup from './MenuHTMLView.html?raw';
import './MenuHTMLView.scss';

export default class MenuHTMLView extends HTMLViewBase {
    private static readonly _LOGO_SELECTOR: string = '.menu-logo';
    private static readonly _LOGO_PATH: string = 'images/logo.webp';

    private readonly _logo: HTMLImageElement;

    constructor() {
        super(ViewId.HTML_MENU, HTMLLayerId.UI_2, DomUtils.CreateElement(markup, HTMLDivElement));
        this._logo = this._generateLogo();
    }

    private _generateLogo(): HTMLImageElement {
        const logo = DomUtils.GetElement(this._htmlElement, MenuHTMLView._LOGO_SELECTOR, HTMLImageElement);
        logo.src = AssetUtils.GetPath(MenuHTMLView._LOGO_PATH);
        return logo;
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
    }
}

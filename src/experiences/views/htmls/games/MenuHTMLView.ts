import { HTMLLayerId } from '@/constants/HTMLLayerId';
import type { InputDevice } from '@/constants/InputDevice';
import { ViewId } from '@/constants/ViewId';
import GyroDynamoManager from '@/managers/GyroDynamoManager';
import TickerManager from '@/managers/TickerManager';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { AssetUtils, DomUtils } from '@benjos/cookware';
import markup from './MenuHTMLView.html?raw';
import './MenuHTMLView.scss';

export default class MenuHTMLView extends HTMLViewBase {
    private static readonly _LOGO_SELECTOR: string = '.menu-logo';
    private static readonly _LOGO_PATH: string = 'images/logo.webp';

    private readonly _logo: HTMLImageElement;
    private _shownDevice: InputDevice | null = null;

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
        this._addCallbacks();
        this._update();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
        this._shownDevice = null;
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        TickerManager.add(this._update);
    }

    private _removeCallbacks(): void {
        TickerManager.remove(this._update);
    }

    private readonly _update = (): void => {
        const device = GyroDynamoManager.device;
        if (device === this._shownDevice) return;
        this._shownDevice = device;
        this._htmlElement.dataset.device = device;
    };
}

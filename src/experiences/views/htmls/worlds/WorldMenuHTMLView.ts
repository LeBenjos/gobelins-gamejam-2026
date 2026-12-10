import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import MainThreeApp from '@/engines/threes/apps/MainThreeApp';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import { DomEvent } from '@benjos/spices';
import markup from './WorldMenuHTMLView.html?raw';
import './WorldMenuHTMLView.scss';

export default class WorldMenuHTMLView extends HTMLViewBase {
    private static readonly _WORLD_1_BUTTON_SELECTOR: string = '.world-1-button';
    private static readonly _WORLD_2_BUTTON_SELECTOR: string = '.world-2-button';

    private readonly _world1Button: HTMLButtonElement;
    private readonly _world2Button: HTMLButtonElement;

    constructor() {
        super(ViewId.HTML_WORLD_MENU, HTMLLayerId.UI_10, DomUtils.CreateElement(markup, HTMLDivElement));
        this._world1Button = DomUtils.GetElement(
            this._htmlElement,
            WorldMenuHTMLView._WORLD_1_BUTTON_SELECTOR,
            HTMLButtonElement
        );
        this._world2Button = DomUtils.GetElement(
            this._htmlElement,
            WorldMenuHTMLView._WORLD_2_BUTTON_SELECTOR,
            HTMLButtonElement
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
        this._world1Button.addEventListener(DomEvent.CLICK, this._onWorld1Click);
        this._world2Button.addEventListener(DomEvent.CLICK, this._onWorld2Click);
    }

    private _removeCallbacks(): void {
        this._world1Button.removeEventListener(DomEvent.CLICK, this._onWorld1Click);
        this._world2Button.removeEventListener(DomEvent.CLICK, this._onWorld2Click);
    }

    private readonly _onWorld1Click = (): void => {
        void MainThreeApp.setCurrentView(ViewId.THREE_WORLD_1);
    };

    private readonly _onWorld2Click = (): void => {
        void MainThreeApp.setCurrentView(ViewId.THREE_WORLD_2);
    };
}

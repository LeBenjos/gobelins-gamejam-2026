import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import GameModel from '@/models/GameModel';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import markup from './RepairHTMLView.html?raw';
import './RepairHTMLView.scss';

export default class RepairHTMLView extends HTMLViewBase {
    private static readonly _TIME_SELECTOR: string = '.repair-time';
    private static readonly _SECONDS_PER_MINUTE: number = 60;

    private readonly _time: HTMLParagraphElement;

    constructor() {
        super(ViewId.HTML_REPAIR, HTMLLayerId.UI_2, DomUtils.CreateElement(markup, HTMLDivElement));
        this._time = DomUtils.GetElement(this._htmlElement, RepairHTMLView._TIME_SELECTOR, HTMLParagraphElement);
    }

    public override init(): void {
        this.reset();
        super.init();
        const totalSeconds = Math.round(GameModel.elapsedTime);
        const minutes = Math.floor(totalSeconds / RepairHTMLView._SECONDS_PER_MINUTE);
        const seconds = totalSeconds % RepairHTMLView._SECONDS_PER_MINUTE;
        this._time.textContent = minutes > 0 ? `en ${minutes} min ${seconds} s` : `en ${seconds} s`;
    }
}

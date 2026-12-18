import { DebugSectionId } from '@/constants/DebugSectionId';
import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import DebugManager from '@/managers/DebugManager';
import GameModel from '@/models/GameModel';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import ScreenStyle from '@/views/htmls/bases/ScreenStyle';
import { DomUtils } from '@benjos/cookware';
import markup from './RepairHTMLView.html?raw';
import './RepairHTMLView.scss';

export default class RepairHTMLView extends HTMLViewBase {
    private static readonly _TIME_SELECTOR: string = '.repair-time';
    private static readonly _SECONDS_PER_MINUTE: number = 60;
    private static readonly _FOLDER_TITLE: string = 'Screen';
    private static readonly _DEFAULT_PARAMS = {
        repairBackdropCenter: 0.15,
        repairBackdropEdge: 0.6,
        repairTitleSize: 3.25,
        repairTimeSize: 0.85,
        repairGap: 0.75,
        repairDelay: 3.5,
    };
    private static readonly _DETAIL_KEYS: (keyof typeof RepairHTMLView._DEFAULT_PARAMS)[] = ['repairGap'];

    private readonly _time: HTMLParagraphElement;
    private readonly _style: ScreenStyle<typeof RepairHTMLView._DEFAULT_PARAMS>;

    constructor() {
        super(ViewId.HTML_REPAIR, HTMLLayerId.UI_2, DomUtils.CreateElement(markup, HTMLDivElement));
        this._time = DomUtils.GetElement(this._htmlElement, RepairHTMLView._TIME_SELECTOR, HTMLParagraphElement);
        this._style = this._generateStyle();
        if (DebugManager.isActive) this._setupDebug();
    }

    private _generateStyle(): ScreenStyle<typeof RepairHTMLView._DEFAULT_PARAMS> {
        return new ScreenStyle(this._htmlElement, RepairHTMLView._DEFAULT_PARAMS, {
            repairBackdropCenter: { min: 0, max: 1, step: 0.01 },
            repairBackdropEdge: { min: 0, max: 1, step: 0.01 },
            repairTitleSize: { min: 1, max: 8, step: 0.05 },
            repairTimeSize: { min: 0.5, max: 3, step: 0.05 },
            repairGap: { min: 0, max: 4, step: 0.05 },
            repairDelay: { min: 0, max: 10, step: 0.1 },
        });
    }

    public override init(): void {
        this.reset();
        super.init();
        const totalSeconds = Math.round(GameModel.elapsedTime);
        const minutes = Math.floor(totalSeconds / RepairHTMLView._SECONDS_PER_MINUTE);
        const seconds = totalSeconds % RepairHTMLView._SECONDS_PER_MINUTE;
        this._time.textContent = minutes > 0 ? `en ${minutes} min ${seconds} s` : `en ${seconds} s`;
    }

    private _setupDebug(): void {
        const folder = DebugManager.getSectionFolder(DebugSectionId.REPAIR, RepairHTMLView._FOLDER_TITLE);
        this._style.setupDebug(folder, RepairHTMLView._DETAIL_KEYS);
    }
}

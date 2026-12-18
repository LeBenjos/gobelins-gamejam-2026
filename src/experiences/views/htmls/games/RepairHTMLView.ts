import { DebugSectionId } from '@/constants/DebugSectionId';
import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import DebugManager from '@/managers/DebugManager';
import GameModel from '@/models/GameModel';
import HullModel from '@/models/HullModel';
import RecordModel from '@/models/RecordModel';
import TimeUtils from '@/utils/TimeUtils';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import ScreenStyle from '@/views/htmls/bases/ScreenStyle';
import { DomUtils } from '@benjos/cookware';
import markup from './RepairHTMLView.html?raw';
import './RepairHTMLView.scss';

interface RepairRow {
    root: HTMLLIElement;
    rank: HTMLSpanElement;
    name: HTMLSpanElement;
    icon: HTMLImageElement;
    time: HTMLSpanElement;
}

export default class RepairHTMLView extends HTMLViewBase {
    private static readonly _TIME_SELECTOR: string = '.repair-time';
    private static readonly _HULL_SELECTOR: string = '.repair-hull';
    private static readonly _NAME_SELECTOR: string = '.repair-name';
    private static readonly _ROW_SELECTOR: string = '.repair-row';
    private static readonly _RANK_SELECTOR: string = '.repair-rank';
    private static readonly _ROW_NAME_SELECTOR: string = '.repair-row-name';
    private static readonly _ROW_ICON_SELECTOR: string = '.repair-row-icon';
    private static readonly _ROW_TIME_SELECTOR: string = '.repair-row-time';
    private static readonly _PLAYER_CLASS: string = 'is-player';
    private static readonly _FOLDER_TITLE: string = 'Screen';
    private static readonly _DEFAULT_PARAMS = {
        repairDelay: 3.5,
        repairShade: 0.55,
    };

    private readonly _time: HTMLParagraphElement;
    private readonly _hull: HTMLParagraphElement;
    private readonly _name: HTMLParagraphElement;
    private readonly _rows: RepairRow[];
    private readonly _style: ScreenStyle<typeof RepairHTMLView._DEFAULT_PARAMS>;

    constructor() {
        super(ViewId.HTML_REPAIR, HTMLLayerId.UI_2, DomUtils.CreateElement(markup, HTMLDivElement));
        this._time = DomUtils.GetElement(this._htmlElement, RepairHTMLView._TIME_SELECTOR, HTMLParagraphElement);
        this._hull = DomUtils.GetElement(this._htmlElement, RepairHTMLView._HULL_SELECTOR, HTMLParagraphElement);
        this._name = DomUtils.GetElement(this._htmlElement, RepairHTMLView._NAME_SELECTOR, HTMLParagraphElement);
        this._rows = this._generateRows();
        this._style = this._generateStyle();
        if (DebugManager.isActive) this._setupDebug();
    }

    private _generateRows(): RepairRow[] {
        return Array.from(this._htmlElement.querySelectorAll<HTMLLIElement>(RepairHTMLView._ROW_SELECTOR), (root) => ({
            root,
            rank: DomUtils.GetElement(root, RepairHTMLView._RANK_SELECTOR, HTMLSpanElement),
            name: DomUtils.GetElement(root, RepairHTMLView._ROW_NAME_SELECTOR, HTMLSpanElement),
            icon: DomUtils.GetElement(root, RepairHTMLView._ROW_ICON_SELECTOR, HTMLImageElement),
            time: DomUtils.GetElement(root, RepairHTMLView._ROW_TIME_SELECTOR, HTMLSpanElement),
        }));
    }

    private _generateStyle(): ScreenStyle<typeof RepairHTMLView._DEFAULT_PARAMS> {
        return new ScreenStyle(this._htmlElement, RepairHTMLView._DEFAULT_PARAMS, {
            repairDelay: { min: 0, max: 10, step: 0.1 },
            repairShade: { min: 0, max: 1, step: 0.01 },
        });
    }

    public override init(): void {
        this.reset();
        super.init();
        this._time.textContent = TimeUtils.FormatClock(GameModel.elapsedTime);
        this._hull.textContent = `${HullModel.points}/${HullModel.maxPoints}`;
        this._showRecord();
        this._addCallbacks();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        RecordModel.onChange.add(this._onRecordChange);
    }

    private _removeCallbacks(): void {
        RecordModel.onChange.remove(this._onRecordChange);
    }

    private readonly _onRecordChange = (): void => {
        this._showRecord();
    };

    private _showRecord(): void {
        this._htmlElement.dataset.recordStep = RecordModel.step;
        this._name.textContent = RecordModel.name;
        const lastSlot = this._rows.length - 1;
        const isPlayerBelow = RecordModel.playerRank > lastSlot;
        this._rows.forEach((row, slot) => {
            this._showRow(row, slot === lastSlot && isPlayerBelow ? RecordModel.playerRank : slot);
        });
    }

    private _showRow(row: RepairRow, rank: number): void {
        const record = RecordModel.getRow(rank);
        row.rank.textContent = `${rank + 1}.`;
        row.name.textContent = record ? record.name : '';
        row.time.textContent = record ? TimeUtils.FormatClock(record.seconds) : '';
        row.icon.hidden = !record?.hasController;
        row.root.classList.toggle(RepairHTMLView._PLAYER_CLASS, rank === RecordModel.playerRank);
    }

    private _setupDebug(): void {
        const folder = DebugManager.getSectionFolder(DebugSectionId.REPAIR, RepairHTMLView._FOLDER_TITLE);
        this._style.setupDebug(folder);
    }
}

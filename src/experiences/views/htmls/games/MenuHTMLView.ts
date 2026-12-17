import { DebugSectionId } from '@/constants/DebugSectionId';
import { HTMLLayerId } from '@/constants/HTMLLayerId';
import type { InputDevice } from '@/constants/InputDevice';
import { ViewId } from '@/constants/ViewId';
import DebugManager from '@/managers/DebugManager';
import GyroDynamoManager from '@/managers/GyroDynamoManager';
import TickerManager from '@/managers/TickerManager';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import ScreenStyle from '@/views/htmls/bases/ScreenStyle';
import { AssetUtils, DomUtils } from '@benjos/cookware';
import markup from './MenuHTMLView.html?raw';
import './MenuHTMLView.scss';

export default class MenuHTMLView extends HTMLViewBase {
    private static readonly _LOGO_SELECTOR: string = '.menu-logo';
    private static readonly _LOGO_PATH: string = 'images/logo.webp';
    private static readonly _FOLDER_TITLE: string = 'Screen';
    private static readonly _DEFAULT_PARAMS = {
        menuBackdropCenter: 0.55,
        menuBackdropEdge: 0.9,
        menuLogoWidth: 36,
        menuKickerSize: 1.25,
        menuKeySize: 0.85,
        menuGoalSize: 1.15,
        menuStartSize: 0.9,
        menuLogoMaxWidth: 70,
        menuGap: 1.5,
        menuRolesGap: 3,
        menuModeSize: 0.75,
        menuRoleNameSize: 0.7,
    };
    private static readonly _DETAIL_KEYS: (keyof typeof MenuHTMLView._DEFAULT_PARAMS)[] = [
        'menuLogoMaxWidth',
        'menuGap',
        'menuRolesGap',
        'menuModeSize',
        'menuRoleNameSize',
    ];

    private readonly _logo: HTMLImageElement;
    private readonly _style: ScreenStyle<typeof MenuHTMLView._DEFAULT_PARAMS>;
    private _shownDevice: InputDevice | null = null;

    constructor() {
        super(ViewId.HTML_MENU, HTMLLayerId.UI_2, DomUtils.CreateElement(markup, HTMLDivElement));
        this._logo = this._generateLogo();
        this._style = this._generateStyle();
        if (DebugManager.isActive) this._setupDebug();
    }

    private _generateLogo(): HTMLImageElement {
        const logo = DomUtils.GetElement(this._htmlElement, MenuHTMLView._LOGO_SELECTOR, HTMLImageElement);
        logo.src = AssetUtils.GetPath(MenuHTMLView._LOGO_PATH);
        return logo;
    }

    private _generateStyle(): ScreenStyle<typeof MenuHTMLView._DEFAULT_PARAMS> {
        return new ScreenStyle(this._htmlElement, MenuHTMLView._DEFAULT_PARAMS, {
            menuBackdropCenter: { min: 0, max: 1, step: 0.01 },
            menuBackdropEdge: { min: 0, max: 1, step: 0.01 },
            menuLogoWidth: { min: 10, max: 60, step: 0.5 },
            menuKickerSize: { min: 0.5, max: 4, step: 0.05 },
            menuKeySize: { min: 0.5, max: 3, step: 0.05 },
            menuGoalSize: { min: 0.5, max: 4, step: 0.05 },
            menuStartSize: { min: 0.5, max: 3, step: 0.05 },
            menuLogoMaxWidth: { min: 20, max: 100, step: 1 },
            menuGap: { min: 0, max: 6, step: 0.1 },
            menuRolesGap: { min: 0, max: 10, step: 0.1 },
            menuModeSize: { min: 0.4, max: 3, step: 0.05 },
            menuRoleNameSize: { min: 0.4, max: 3, step: 0.05 },
        });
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

    private _setupDebug(): void {
        const folder = DebugManager.getSectionFolder(DebugSectionId.MENU, MenuHTMLView._FOLDER_TITLE);
        this._style.setupDebug(folder, MenuHTMLView._DETAIL_KEYS);
    }
}

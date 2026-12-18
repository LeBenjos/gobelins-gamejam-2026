import { HTMLLayerId } from '@/constants/HTMLLayerId';
import type { InputDevice } from '@/constants/InputDevice';
import { ViewId, type HTMLViewId } from '@/constants/ViewId';
import type HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import DebugManager from '@/managers/DebugManager';
import GyroDynamoManager from '@/managers/GyroDynamoManager';
import TickerManager from '@/managers/TickerManager';
import ScreenPalette from '@/views/htmls/bases/ScreenPalette';
import LedStripsHTMLView from '@/views/htmls/debugs/LedStripsHTMLView';
import ZoneMapHTMLView from '@/views/htmls/debugs/ZoneMapHTMLView';
import CalibrationHTMLView from '@/views/htmls/games/CalibrationHTMLView';
import CutsceneHTMLView from '@/views/htmls/games/CutsceneHTMLView';
import GameOverHTMLView from '@/views/htmls/games/GameOverHTMLView';
import HudHTMLView from '@/views/htmls/games/HudHTMLView';
import MenuHTMLView from '@/views/htmls/games/MenuHTMLView';
import PitchHTMLView from '@/views/htmls/games/PitchHTMLView';
import RepairHTMLView from '@/views/htmls/games/RepairHTMLView';
import TutorialBoardHTMLView from '@/views/htmls/games/TutorialBoardHTMLView';
import TutorialCaptainHTMLView from '@/views/htmls/games/TutorialCaptainHTMLView';
import TutorialToolsHTMLView from '@/views/htmls/games/TutorialToolsHTMLView';
import TutorialSetupHTMLView from '@/views/htmls/games/TutorialSetupHTMLView';
import TutorialScoutHTMLView from '@/views/htmls/games/TutorialScoutHTMLView';
import InputsHTMLView from '@/views/htmls/inputs/InputsHTMLView';
import LoaderHTMLView from '@/views/htmls/loaders/LoaderHTMLView';
import { DomUtils } from '@benjos/cookware';

class HTMLEngine {
    private static readonly _ENTRY_VIEW_IDS: HTMLViewId[] = [];

    declare private _domElementContainer: HTMLElement;
    private readonly _viewBuilder = new Map<HTMLViewId, new () => HTMLViewBase>();
    private readonly _views = new Map<HTMLViewId, HTMLViewBase>();
    private readonly _currentViewByLayer = new Map<HTMLLayerId, HTMLViewBase>();
    private _device: InputDevice | null = null;

    public init(): void {
        this._domElementContainer = DomUtils.GetApp();
        ScreenPalette.init();
        this._updateDevice();
        this._addCallbacks();
        this._declareViews();
        this._generateView(ViewId.HTML_LOADER).init();
        if (DebugManager.isActive) this._generateDeclaredViews();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        TickerManager.add(this._updateDevice);
    }

    private _removeCallbacks(): void {
        TickerManager.remove(this._updateDevice);
    }

    private readonly _updateDevice = (): void => {
        const device = GyroDynamoManager.device;
        if (device === this._device) return;
        this._device = device;
        this._domElementContainer.dataset.device = device;
    };

    private _declareViews(): void {
        this._viewBuilder.set(ViewId.HTML_LOADER, LoaderHTMLView);
        this._viewBuilder.set(ViewId.HTML_INPUTS, InputsHTMLView);
        this._viewBuilder.set(ViewId.HTML_MENU, MenuHTMLView);
        this._viewBuilder.set(ViewId.HTML_CALIBRATION, CalibrationHTMLView);
        this._viewBuilder.set(ViewId.HTML_TUTORIAL_BOARD, TutorialBoardHTMLView);
        this._viewBuilder.set(ViewId.HTML_PITCH, PitchHTMLView);
        this._viewBuilder.set(ViewId.HTML_TUTORIAL_SETUP, TutorialSetupHTMLView);
        this._viewBuilder.set(ViewId.HTML_TUTORIAL_SCOUT, TutorialScoutHTMLView);
        this._viewBuilder.set(ViewId.HTML_TUTORIAL_CAPTAIN, TutorialCaptainHTMLView);
        this._viewBuilder.set(ViewId.HTML_TUTORIAL_TOOLS, TutorialToolsHTMLView);
        this._viewBuilder.set(ViewId.HTML_CUTSCENE, CutsceneHTMLView);
        this._viewBuilder.set(ViewId.HTML_HUD, HudHTMLView);
        this._viewBuilder.set(ViewId.HTML_REPAIR, RepairHTMLView);
        this._viewBuilder.set(ViewId.HTML_GAME_OVER, GameOverHTMLView);
        this._viewBuilder.set(ViewId.HTML_ZONE_MAP, ZoneMapHTMLView);
        this._viewBuilder.set(ViewId.HTML_LED_STRIPS, LedStripsHTMLView);
    }

    private _generateDeclaredViews(): void {
        for (const viewId of this._viewBuilder.keys()) {
            if (!this._views.has(viewId)) this._generateView(viewId);
        }
    }

    private _generateView(viewId: HTMLViewId): HTMLViewBase {
        const ViewConstructor = this._viewBuilder.get(viewId);
        if (!ViewConstructor) throw new Error(`[HTMLEngine]: view '${viewId}' is not declared`);
        const view = new ViewConstructor();
        view.htmlElement.style.zIndex = String(Object.values(HTMLLayerId).indexOf(view.layerId) + 1);
        this._views.set(viewId, view);
        return view;
    }

    public async setEntryViews(): Promise<void> {
        await Promise.all(HTMLEngine._ENTRY_VIEW_IDS.map((viewId) => this.show(viewId)));
    }

    public async show(viewId: HTMLViewId): Promise<void> {
        const view = this.getViewById(viewId) ?? this._generateView(viewId);
        const previousView = this._currentViewByLayer.get(view.layerId);
        if (previousView === view) return;
        this._currentViewByLayer.set(view.layerId, view);
        const transitions = [this._mountView(view)];
        if (previousView) transitions.push(this._unmountView(previousView));
        await Promise.all(transitions);
    }

    public async hide(viewId: HTMLViewId): Promise<void> {
        const view = this.getViewById(viewId);
        if (!view || !this._isShown(view)) return;
        this._currentViewByLayer.delete(view.layerId);
        await this._unmountView(view);
    }

    private async _mountView(view: HTMLViewBase): Promise<void> {
        if (!view.htmlElement.isConnected) this._domElementContainer.appendChild(view.htmlElement);
        view.init();
        await view.show();
    }

    private async _unmountView(view: HTMLViewBase): Promise<void> {
        await view.hide();
        if (this._isShown(view)) return;
        view.reset();
        view.htmlElement.remove();
    }

    private _isShown(view: HTMLViewBase): boolean {
        return this._currentViewByLayer.get(view.layerId) === view;
    }

    public getViewById(viewId: HTMLViewId): HTMLViewBase | null {
        return this._views.get(viewId) ?? null;
    }
}

export default new HTMLEngine();

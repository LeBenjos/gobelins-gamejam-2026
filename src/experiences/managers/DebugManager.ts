import type { DebugSectionId } from '@/constants/DebugSectionId';
import { Action } from '@benjos/cookware';
import { KeyboardCode } from '@benjos/spices';
import type Stats from 'stats-gl';
import type { WebGPURenderer } from 'three/webgpu';
import type { FolderApi, Pane } from 'tweakpane';
import DebugFrameStats from './debugs/DebugFrameStats';
import DebugLabels from './debugs/DebugLabels';
import DebugPanel from './debugs/DebugPanel';
import DebugPause from './debugs/DebugPause';
import DebugSearch from './debugs/DebugSearch';
import DebugSections from './debugs/DebugSections';
import DebugShortcuts from './debugs/DebugShortcuts';
import DebugStats from './debugs/DebugStats';
import DebugValues from './debugs/DebugValues';
import DomKeyboardManager from './doms/DomKeyboardManager';

class DebugManager {
    private static readonly _IS_ACTIVE_STRING: string = '#debug';
    private static readonly _TOGGLE_HIDDEN_KEYS: string[] = [KeyboardCode.SHIFT_LEFT, KeyboardCode.KEY_H];
    private static readonly _DEV_TITLE: string = 'Dev';

    private readonly _isActive = window.location.hash === DebugManager._IS_ACTIVE_STRING;
    private _isDebugVisible = true;
    private _paneClass: typeof Pane | null = null;
    private _statsClass: typeof Stats | null = null;
    private _panel: DebugPanel | null = null;
    private _stats: DebugStats | null = null;
    private _frameStats: DebugFrameStats | null = null;
    private _pause: DebugPause | null = null;
    private _values: DebugValues | null = null;
    private _search: DebugSearch | null = null;
    private _labels: DebugLabels | null = null;
    private _shortcuts: DebugShortcuts | null = null;
    private _sections: DebugSections | null = null;
    private _devFolder: FolderApi | null = null;
    public readonly onToggleVisibility = new Action();
    public readonly onSectionShow = new Action<[DebugSectionId]>();

    public async load(): Promise<void> {
        if (!this.isActive) return;
        const [{ Pane }, { default: Stats }] = await Promise.all([import('tweakpane'), import('stats-gl')]);
        this._paneClass = Pane;
        this._statsClass = Stats;
    }

    public init(): void {
        if (!this.isActive) return;
        this._panel = this._generatePanel();
        this._stats = this._generateStats();
        this._frameStats = this._generateFrameStats();
        this._pause = this._generatePause();
        this._values = this._generateValues(this._panel);
        this._search = this._generateSearch(this._panel);
        this._labels = this._generateLabels(this._panel);
        this._shortcuts = this._generateShortcuts();
        this._sections = this._generateSections();
        this._search.setupDebug(this._panel.root);
        this._values.ignore(this._search.binding);
        this._values.setupDebug(this._panel.root);
        this._shortcuts.setupDebug(this._panel.root);
        this._sections.setupDebug(this._panel.root);
        this._devFolder = this._generateDevFolder(this._panel);
        this._setupExperienceFolder(this._frameStats, this._pause);
        this._panel.init();
        this._stats.init();
        this._frameStats.init();
        this._values.init();
        this._search.init();
        this._labels.init();
        this._addCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        DomKeyboardManager.onKeyDown.add(this._onKeyDown);
        this._getSections().onShow.add(this._onSectionShow);
    }

    private _removeCallbacks(): void {
        DomKeyboardManager.onKeyDown.remove(this._onKeyDown);
        this._getSections().onShow.remove(this._onSectionShow);
    }

    private _generatePanel(): DebugPanel {
        if (!this._paneClass)
            throw new Error('[DebugManager]: the debug panel needs #debug and DebugManager.load() to have run');
        return new DebugPanel(this._paneClass);
    }

    private _generateStats(): DebugStats {
        if (!this._statsClass)
            throw new Error('[DebugManager]: stats-gl needs #debug and DebugManager.load() to have run');
        return new DebugStats(this._statsClass);
    }

    private _generateFrameStats(): DebugFrameStats {
        return new DebugFrameStats();
    }

    private _generatePause(): DebugPause {
        return new DebugPause();
    }

    private _generateValues(panel: DebugPanel): DebugValues {
        return new DebugValues(panel.root);
    }

    private _generateSearch(panel: DebugPanel): DebugSearch {
        return new DebugSearch(panel.root);
    }

    private _generateLabels(panel: DebugPanel): DebugLabels {
        return new DebugLabels(panel.root);
    }

    private _generateShortcuts(): DebugShortcuts {
        return new DebugShortcuts();
    }

    private _generateSections(): DebugSections {
        return new DebugSections();
    }

    private _generateDevFolder(panel: DebugPanel): FolderApi {
        return panel.addFolder(DebugManager._DEV_TITLE);
    }

    private _setupExperienceFolder(frameStats: DebugFrameStats, pause: DebugPause): void {
        const experienceFolder = this.addFolder('Experience');
        experienceFolder.addButton({ title: 'togglePause' }).on('click', () => pause.toggle());
        frameStats.setupDebug(experienceFolder);
    }

    private _getPanel(): DebugPanel {
        if (!this._panel)
            throw new Error('[DebugManager]: the debug panel needs #debug and DebugManager.init() to have run');
        return this._panel;
    }

    private _getStats(): DebugStats {
        if (!this._stats) throw new Error('[DebugManager]: stats-gl needs #debug and DebugManager.init() to have run');
        return this._stats;
    }

    private _getSections(): DebugSections {
        if (!this._sections)
            throw new Error('[DebugManager]: the debug panel needs #debug and DebugManager.init() to have run');
        return this._sections;
    }

    private _getDevFolder(): FolderApi {
        if (!this._devFolder)
            throw new Error('[DebugManager]: the debug panel needs #debug and DebugManager.init() to have run');
        return this._devFolder;
    }

    public addFolder(title: string): FolderApi {
        return this._getDevFolder().addFolder({ title, expanded: false });
    }

    public getSectionFolder(sectionId: DebugSectionId, title: string): FolderApi {
        return this._getSections().getFolder(sectionId, title);
    }

    public addStats(renderer: WebGPURenderer, title: string): void {
        this._getStats().add(renderer, title);
    }

    private readonly _onSectionShow = (sectionId: DebugSectionId): void => {
        this.onSectionShow.execute(sectionId);
    };

    private readonly _onKeyDown = (e: KeyboardEvent): void => {
        if (e.repeat) return;
        if (DomKeyboardManager.areAllKeysDown(DebugManager._TOGGLE_HIDDEN_KEYS)) {
            this._toggleVisibility();
        }
    };

    private _toggleVisibility(): void {
        this._isDebugVisible = !this._isDebugVisible;
        this._getPanel().setIsHidden(!this._isDebugVisible);
        this._getStats().setIsHidden(!this._isDebugVisible);
        this.onToggleVisibility.execute();
    }

    public get isActive(): boolean {
        return this._isActive;
    }
}

export default new DebugManager();

import { Action } from '@benjos/cookware';
import { KeyboardCode } from '@benjos/spices';
import type Stats from 'stats-gl';
import type { WebGPURenderer } from 'three/webgpu';
import type { FolderApi, Pane } from 'tweakpane';
import DebugFrameStats from './debugs/DebugFrameStats';
import DebugPanel from './debugs/DebugPanel';
import DebugPause from './debugs/DebugPause';
import DebugShortcuts from './debugs/DebugShortcuts';
import DebugStats from './debugs/DebugStats';
import DebugValues from './debugs/DebugValues';
import DomKeyboardManager from './doms/DomKeyboardManager';

class DebugManager {
    private static readonly _IS_ACTIVE_STRING: string = '#debug';
    private static readonly _TOGGLE_HIDDEN_KEYS: string[] = [KeyboardCode.SHIFT_LEFT, KeyboardCode.KEY_H];

    private readonly _isActive = window.location.hash === DebugManager._IS_ACTIVE_STRING;
    private _isDebugVisible = true;
    private _paneClass: typeof Pane | null = null;
    private _statsClass: typeof Stats | null = null;
    private _panel: DebugPanel | null = null;
    private _stats: DebugStats | null = null;
    private _frameStats: DebugFrameStats | null = null;
    private _pause: DebugPause | null = null;
    private _values: DebugValues | null = null;
    private _shortcuts: DebugShortcuts | null = null;
    public readonly onToggleVisibility = new Action();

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
        this._shortcuts = this._generateShortcuts();
        this._setupValuesButtons(this._panel, this._values);
        this._shortcuts.setupDebug(this._panel.root);
        this._setupExperienceFolder(this._frameStats, this._pause);
        this._stats.init();
        this._frameStats.init();
        this._values.init();
        this._addCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        DomKeyboardManager.onKeyDown.add(this._onKeyDown);
    }

    private _removeCallbacks(): void {
        DomKeyboardManager.onKeyDown.remove(this._onKeyDown);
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

    private _generateShortcuts(): DebugShortcuts {
        return new DebugShortcuts();
    }

    private _setupValuesButtons(panel: DebugPanel, values: DebugValues): void {
        panel.root.addButton({ title: 'exportChangedValues' }).on('click', () => values.export());
        panel.root.addButton({ title: 'importValues' }).on('click', () => values.import());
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

    public addFolder(title: string): FolderApi {
        return this._getPanel().addFolder(title);
    }

    public addStats(renderer: WebGPURenderer, title: string): void {
        this._getStats().add(renderer, title);
    }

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

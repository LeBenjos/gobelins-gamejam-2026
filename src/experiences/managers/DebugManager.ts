import { Action } from '@benjos/cookware';
import { KeyboardCode } from '@benjos/spices';
import type { WebGLRenderer } from 'three';
import type { ThreePerf } from 'three-perf';
import type { FolderApi, Pane } from 'tweakpane';
import DebugFrameStats from './debugs/DebugFrameStats';
import DebugPanel from './debugs/DebugPanel';
import DebugPause from './debugs/DebugPause';
import DebugThreePerfs from './debugs/DebugThreePerfs';
import DomKeyboardManager from './doms/DomKeyboardManager';

class DebugManager {
    private static readonly _IS_ACTIVE_STRING: string = '#debug';
    private static readonly _TOGGLE_HIDDEN_KEYS: string[] = [KeyboardCode.SHIFT_LEFT, KeyboardCode.KEY_H];

    private readonly _isActive = window.location.hash === DebugManager._IS_ACTIVE_STRING;
    private _isDebugVisible = true;
    private _paneClass: typeof Pane | null = null;
    private _threePerfClass: typeof ThreePerf | null = null;
    private _panel: DebugPanel | null = null;
    private _threePerfs: DebugThreePerfs | null = null;
    private _frameStats: DebugFrameStats | null = null;
    private _pause: DebugPause | null = null;
    public readonly onToggleVisibility = new Action();

    public async load(): Promise<void> {
        if (!this.isActive) return;
        const [{ Pane }, { ThreePerf }] = await Promise.all([import('tweakpane'), import('three-perf')]);
        this._paneClass = Pane;
        this._threePerfClass = ThreePerf;
    }

    public init(): void {
        if (!this.isActive) return;
        this._panel = this._generatePanel();
        this._threePerfs = this._generateThreePerfs();
        this._frameStats = this._generateFrameStats();
        this._pause = this._generatePause();
        this._setupExperienceFolder(this._frameStats, this._pause);
        this._threePerfs.init();
        this._frameStats.init();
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

    private _generateThreePerfs(): DebugThreePerfs {
        if (!this._threePerfClass)
            throw new Error('[DebugManager]: three-perf needs #debug and DebugManager.load() to have run');
        return new DebugThreePerfs(this._threePerfClass);
    }

    private _generateFrameStats(): DebugFrameStats {
        return new DebugFrameStats();
    }

    private _generatePause(): DebugPause {
        return new DebugPause();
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

    private _getThreePerfs(): DebugThreePerfs {
        if (!this._threePerfs)
            throw new Error('[DebugManager]: three-perf needs #debug and DebugManager.init() to have run');
        return this._threePerfs;
    }

    public addFolder(title: string): FolderApi {
        return this._getPanel().addFolder(title);
    }

    public addThreePerf(renderer: WebGLRenderer, title: string): void {
        this._getThreePerfs().add(renderer, title);
    }

    public beginPerf(renderer: WebGLRenderer): void {
        if (!this._threePerfs) return;
        this._threePerfs.begin(renderer);
    }

    public endPerf(renderer: WebGLRenderer): void {
        if (!this._threePerfs) return;
        this._threePerfs.end(renderer);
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
        this._getThreePerfs().setIsHidden(!this._isDebugVisible);
        this.onToggleVisibility.execute();
    }

    public get isActive(): boolean {
        return this._isActive;
    }
}

export default new DebugManager();

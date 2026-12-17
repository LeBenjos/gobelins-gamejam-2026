import { DomEvent } from '@benjos/spices';
import type { FolderApi, Pane } from 'tweakpane';

export default class DebugPanel {
    private static readonly _TITLE: string = 'Debug Panel';
    private static readonly _CONTAINER_CLASS_NAME: string = 'debug-panel';

    private readonly _paneClass: typeof Pane;
    private readonly _pane: Pane;

    constructor(paneClass: typeof Pane) {
        this._paneClass = paneClass;
        this._pane = this._generatePane();
    }

    private _generatePane(): Pane {
        const container = document.createElement('div');
        container.classList.add(DebugPanel._CONTAINER_CLASS_NAME);
        document.body.appendChild(container);
        return new this._paneClass({ container, title: DebugPanel._TITLE, expanded: false });
    }

    public init(): void {
        this._addCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        this._pane.element.addEventListener(DomEvent.KEY_DOWN, this._onKeyboardEvent);
        this._pane.element.addEventListener(DomEvent.KEY_UP, this._onKeyboardEvent);
    }

    private _removeCallbacks(): void {
        this._pane.element.removeEventListener(DomEvent.KEY_DOWN, this._onKeyboardEvent);
        this._pane.element.removeEventListener(DomEvent.KEY_UP, this._onKeyboardEvent);
    }

    public addFolder(title: string): FolderApi {
        return this._pane.addFolder({ title, expanded: false });
    }

    public setIsHidden(isHidden: boolean): void {
        this._pane.hidden = isHidden;
    }

    private readonly _onKeyboardEvent = (e: KeyboardEvent): void => {
        if (e.target instanceof HTMLInputElement) e.stopPropagation();
    };

    public get root(): FolderApi {
        return this._pane;
    }
}

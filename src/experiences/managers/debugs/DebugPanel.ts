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

    public addFolder(title: string): FolderApi {
        return this._pane.addFolder({ title, expanded: false });
    }

    public setIsHidden(isHidden: boolean): void {
        this._pane.hidden = isHidden;
    }

    public get root(): FolderApi {
        return this._pane;
    }
}

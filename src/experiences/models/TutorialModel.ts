import { TutorialPageId } from '@/constants/TutorialPageId';
import { Action } from '@benjos/cookware';
import type { FolderApi } from 'tweakpane';

class TutorialModel {
    private static readonly _SEQUENCE: readonly [TutorialPageId, ...TutorialPageId[]] = [
        TutorialPageId.PITCH,
        TutorialPageId.SETUP,
        TutorialPageId.SCOUT,
        TutorialPageId.CAPTAIN,
        TutorialPageId.TOOLS,
    ];

    private _page: TutorialPageId = TutorialModel._SEQUENCE[0];
    private _pageTime = 0;
    public readonly onPageChange = new Action<[TutorialPageId]>();
    public readonly onComplete = new Action();

    public reset(): void {
        this._pageTime = 0;
        this._setPage(TutorialModel._SEQUENCE[0]);
    }

    public next(): void {
        const nextPage = TutorialModel._SEQUENCE[TutorialModel._SEQUENCE.indexOf(this._page) + 1];
        if (!nextPage) {
            this.onComplete.execute();
            return;
        }
        this._setPage(nextPage);
    }

    public skip(): void {
        this.onComplete.execute();
    }

    private _setPage(page: TutorialPageId): void {
        if (page === this._page) return;
        this._page = page;
        this._pageTime = 0;
        this.onPageChange.execute(page);
    }

    public update(dt: number): void {
        this._pageTime += dt;
    }

    public setupDebug(folder: FolderApi): void {
        const tutorialFolder = folder.addFolder({ title: 'Tutorial Model', expanded: false });
        tutorialFolder.addBinding(this, 'page', { readonly: true });
    }

    public get page(): TutorialPageId {
        return this._page;
    }

    public get pageTime(): number {
        return this._pageTime;
    }
}

export default new TutorialModel();

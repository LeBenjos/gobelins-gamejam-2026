import { InputDevice } from '@/constants/InputDevice';
import { TutorialPageId } from '@/constants/TutorialPageId';
import { Action } from '@benjos/cookware';
import type { FolderApi } from 'tweakpane';

class TutorialModel {
    private static readonly _FIRST_PAGE: TutorialPageId = TutorialPageId.PITCH;
    private static readonly _SEQUENCES: Readonly<Record<InputDevice, readonly TutorialPageId[]>> = {
        [InputDevice.CONTROLLER]: [
            TutorialPageId.PITCH,
            TutorialPageId.SETUP,
            TutorialPageId.CAPTAIN,
            TutorialPageId.SCOUT,
            TutorialPageId.TOOLS,
        ],
        [InputDevice.GAMEPAD]: [TutorialPageId.PITCH, TutorialPageId.SETUP, TutorialPageId.SCOUT, TutorialPageId.TOOLS],
        [InputDevice.KEYBOARD]: [
            TutorialPageId.PITCH,
            TutorialPageId.SETUP,
            TutorialPageId.SCOUT,
            TutorialPageId.TOOLS,
        ],
        [InputDevice.MACHINE]: [
            TutorialPageId.PITCH,
            TutorialPageId.CAPTAIN,
            TutorialPageId.SCOUT,
            TutorialPageId.TOOLS,
        ],
    };

    private readonly _shownPages = new Set<TutorialPageId>();
    private _page: TutorialPageId = TutorialModel._FIRST_PAGE;
    private _pageTime = 0;
    public readonly onPageChange = new Action<[TutorialPageId]>();
    public readonly onComplete = new Action();

    public reset(): void {
        this._pageTime = 0;
        this._shownPages.clear();
        this._setPage(TutorialModel._FIRST_PAGE);
    }

    public next(device: InputDevice): void {
        const nextPage = TutorialModel._SEQUENCES[device].find((page) => !this._shownPages.has(page));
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
        this._shownPages.add(page);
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

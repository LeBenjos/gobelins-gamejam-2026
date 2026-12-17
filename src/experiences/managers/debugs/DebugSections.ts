import type { DebugSectionId } from '@/constants/DebugSectionId';
import DebugSectionRegistry from '@/registries/DebugSectionRegistry';
import { Action } from '@benjos/cookware';
import type { FolderApi } from 'tweakpane';

export default class DebugSections {
    private static readonly _SHOW_TITLE: string = 'Show';
    private static readonly _SHOW_CLASS_NAME: string = 'debug-section-show';
    private static readonly _HINT_CLASS_NAME: string = 'debug-section-hint';

    private readonly _folders = new Map<DebugSectionId, Map<string, FolderApi>>();
    public readonly onShow = new Action<[DebugSectionId]>();

    public setupDebug(folder: FolderApi): void {
        for (const id of DebugSectionRegistry.ids) this._folders.set(id, this._generateSection(folder, id));
    }

    private _generateSection(folder: FolderApi, id: DebugSectionId): Map<string, FolderApi> {
        const { title, hint, folderTitles } = DebugSectionRegistry.get(id);
        const sectionFolder = folder.addFolder({ title, expanded: false });
        this._addShowButton(sectionFolder, id, hint);
        const folders = new Map<string, FolderApi>();
        for (const folderTitle of folderTitles) {
            folders.set(folderTitle, sectionFolder.addFolder({ title: folderTitle, expanded: false }));
        }
        return folders;
    }

    private _addShowButton(folder: FolderApi, id: DebugSectionId, hint: string): void {
        const button = folder.addButton({ title: DebugSections._SHOW_TITLE });
        button.on('click', () => this.onShow.execute(id));
        const hintElement = document.createElement('p');
        hintElement.classList.add(DebugSections._HINT_CLASS_NAME);
        hintElement.textContent = hint;
        button.element.classList.add(DebugSections._SHOW_CLASS_NAME);
        button.element.prepend(hintElement);
    }

    public getFolder(id: DebugSectionId, title: string): FolderApi {
        const folder = this._folders.get(id)?.get(title);
        if (!folder) throw new Error(`[DebugSections]: section '${id}' has no folder '${title}'`);
        return folder;
    }
}

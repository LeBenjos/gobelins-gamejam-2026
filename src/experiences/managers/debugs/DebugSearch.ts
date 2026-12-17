import TextUtils from '@/utils/TextUtils';
import { DomEvent } from '@benjos/spices';
import type { BladeApi, FolderApi } from 'tweakpane';
import DebugBlades from './DebugBlades';

interface DebugSearchState {
    search: string;
}

export default class DebugSearch {
    private static readonly _FILTERED_CLASS_NAME: string = 'debug-filtered';
    private static readonly _INPUT_SELECTOR: string = 'input';
    private static readonly _PLACEHOLDER: string = 'water foam, fog color, camera…';
    private static readonly _WORD_SEPARATOR: RegExp = /\s+/;

    private readonly _root: FolderApi;
    private readonly _state: DebugSearchState = { search: '' };
    private readonly _expandedStates = new Map<FolderApi, boolean>();
    declare private _binding: BladeApi;
    declare private _input: HTMLInputElement;

    constructor(root: FolderApi) {
        this._root = root;
    }

    public setupDebug(folder: FolderApi): void {
        this._binding = folder.addBinding(this._state, 'search');
        this._input = this._getInput(this._binding);
        this._input.placeholder = DebugSearch._PLACEHOLDER;
    }

    public init(): void {
        this._addCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        this._input.addEventListener(DomEvent.INPUT, this._onInput);
    }

    private _removeCallbacks(): void {
        this._input.removeEventListener(DomEvent.INPUT, this._onInput);
    }

    private _getInput(binding: BladeApi): HTMLInputElement {
        const input = binding.element.querySelector(DebugSearch._INPUT_SELECTOR);
        if (!(input instanceof HTMLInputElement)) throw new Error('[DebugSearch]: the search binding has no input');
        return input;
    }

    private _filter(query: string): void {
        const words = query.toLowerCase().split(DebugSearch._WORD_SEPARATOR).filter(Boolean);
        if (words.length === 0) {
            this._clear();
            return;
        }
        if (this._expandedStates.size === 0) this._saveExpandedStates(this._root);
        this._filterFolder(this._root, '', words);
    }

    private _filterFolder(folder: FolderApi, path: string, words: string[]): boolean {
        let hasMatch = false;
        for (const child of folder.children) {
            if (child === this._binding) continue;
            const isMatch = DebugBlades.IsFolder(child)
                ? this._filterFolder(child, `${path} ${child.title ?? ''}`, words)
                : this._matches(`${path} ${this._getBladeText(child)}`, words);
            this._setIsFiltered(child, !isMatch);
            if (isMatch) hasMatch = true;
        }
        if (hasMatch) folder.expanded = true;
        return hasMatch;
    }

    private _matches(text: string, words: string[]): boolean {
        const lowerText = text.toLowerCase();
        return words.every((word) => lowerText.includes(word));
    }

    private _getBladeText(blade: BladeApi): string {
        if (DebugBlades.IsBinding(blade)) {
            const label = blade.label ?? blade.key;
            return `${label} ${TextUtils.CamelCaseToSentence(label)}`;
        }
        if (DebugBlades.IsButton(blade)) return `${blade.label ?? ''} ${blade.title}`;
        return '';
    }

    private _setIsFiltered(blade: BladeApi, isFiltered: boolean): void {
        blade.element.classList.toggle(DebugSearch._FILTERED_CLASS_NAME, isFiltered);
    }

    private _clear(): void {
        this._clearFolder(this._root);
        for (const [folder, isExpanded] of this._expandedStates) folder.expanded = isExpanded;
        this._expandedStates.clear();
    }

    private _clearFolder(folder: FolderApi): void {
        for (const child of folder.children) {
            this._setIsFiltered(child, false);
            if (DebugBlades.IsFolder(child)) this._clearFolder(child);
        }
    }

    private _saveExpandedStates(folder: FolderApi): void {
        for (const child of folder.children) {
            if (!DebugBlades.IsFolder(child)) continue;
            this._expandedStates.set(child, child.expanded);
            this._saveExpandedStates(child);
        }
    }

    private readonly _onInput = (): void => {
        this._filter(this._input.value);
    };

    public get binding(): BladeApi {
        return this._binding;
    }
}

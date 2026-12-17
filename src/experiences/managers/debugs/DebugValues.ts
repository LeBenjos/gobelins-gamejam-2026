import TextUtils from '@/utils/TextUtils';
import { DomEvent } from '@benjos/spices';
import { Color } from 'three';
import type { BladeApi, ButtonApi, FolderApi, InputBindingApi, TpChangeEvent } from 'tweakpane';
import DebugBlades from './DebugBlades';

interface DebugValueChange {
    from: unknown;
    to: unknown;
    key?: string;
}

type DebugValuesFile = Record<string, Record<string, DebugValueChange>>;

interface DebugBindingState {
    key: string;
    value: unknown;
    readonly?: boolean;
}

interface DebugBindingEntry {
    binding: InputBindingApi;
    folders: FolderApi[];
    path: string;
    label: string;
}

export default class DebugValues {
    private static readonly _FILE_NAME: string = 'debug-values.json';
    private static readonly _FILE_TYPE: string = 'application/json';
    private static readonly _PATH_SEPARATOR: string = ' / ';
    private static readonly _JSON_INDENT: number = 4;
    private static readonly _NUMBER_PRECISION: number = 1e6;
    private static readonly _UNIFORM_KEY: string = 'value';
    private static readonly _CHANGED_CLASS_NAME: string = 'debug-changed';
    private static readonly _HAS_CHANGES_CLASS_NAME: string = 'debug-has-changes';
    private static readonly _SHOWING_BEFORE_CLASS_NAME: string = 'debug-showing-before';
    private static readonly _EXPORT_TITLE: string = 'Export changes';
    private static readonly _IMPORT_TITLE: string = 'Import changes';
    private static readonly _CHANGES_TITLE: string = 'Changes';
    private static readonly _SHOW_BEFORE_TITLE: string = 'Show before';
    private static readonly _SHOW_AFTER_TITLE: string = 'Show after';
    private static readonly _RESET_ALL_TITLE: string = 'Reset all';
    private static readonly _CHANGE_LABEL_SEPARATOR: string = ' › ';
    private static readonly _CHANGE_VALUE_SEPARATOR: string = ' → ';
    private static readonly _CHANGE_HINT: string = 'click to reset';

    private readonly _root: FolderApi;
    private readonly _initialValues = new Map<InputBindingApi, unknown>();
    private readonly _editedBindings = new Set<InputBindingApi>();
    private readonly _ignoredBlades = new Set<BladeApi>();
    private readonly _afterValues = new Map<InputBindingApi, unknown>();
    private readonly _changeButtons: ButtonApi[] = [];
    private readonly _fileInput: HTMLInputElement;
    private _isShowingBefore = false;
    private _isApplying = false;
    private _inputTarget: EventTarget | null = null;
    declare private _exportButton: ButtonApi;
    declare private _changesFolder: FolderApi;
    declare private _compareButton: ButtonApi;

    constructor(root: FolderApi) {
        this._root = root;
        this._fileInput = this._generateFileInput();
    }

    private _generateFileInput(): HTMLInputElement {
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = DebugValues._FILE_TYPE;
        return fileInput;
    }

    public init(): void {
        this._addCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        this._root.on('change', this._onChange);
        this._root.element.addEventListener(DomEvent.POINTER_DOWN, this._onPanelInput, true);
        this._root.element.addEventListener(DomEvent.FOCUS_IN, this._onPanelInput, true);
        this._fileInput.addEventListener(DomEvent.CHANGE, this._onFileChange);
    }

    private _removeCallbacks(): void {
        this._root.off('change', this._onChange);
        this._root.element.removeEventListener(DomEvent.POINTER_DOWN, this._onPanelInput, true);
        this._root.element.removeEventListener(DomEvent.FOCUS_IN, this._onPanelInput, true);
        this._fileInput.removeEventListener(DomEvent.CHANGE, this._onFileChange);
    }

    public ignore(blade: BladeApi): void {
        this._ignoredBlades.add(blade);
    }

    public export(): void {
        const values: DebugValuesFile = {};
        for (const { binding, path, label } of this._getChangedEntries()) {
            if (!values[path]) values[path] = {};
            const change: DebugValueChange = {
                from: this._initialValues.get(binding) ?? null,
                to: this._getAfterValue(binding),
            };
            if (binding.key !== label && binding.key !== DebugValues._UNIFORM_KEY) change.key = binding.key;
            values[path][label] = change;
        }
        this._download(JSON.stringify(values, null, DebugValues._JSON_INDENT));
    }

    public import(): void {
        this._fileInput.value = '';
        this._fileInput.click();
    }

    public toggleBefore(): void {
        if (this._isShowingBefore) this._showAfter();
        else this._showBefore();
    }

    public resetAll(): void {
        if (this._isShowingBefore) this._showAfter();
        for (const { binding } of this._getChangedEntries()) {
            this._applyQuietly(binding, this._initialValues.get(binding));
        }
        this._editedBindings.clear();
        this._refreshChanges();
    }

    private _reset(binding: InputBindingApi): void {
        if (this._isShowingBefore) this._showAfter();
        this._applyQuietly(binding, this._initialValues.get(binding));
        this._editedBindings.delete(binding);
        this._refreshChanges();
    }

    private _showBefore(): void {
        for (const { binding } of this._getChangedEntries()) {
            this._afterValues.set(binding, this._getCurrentValue(binding));
            this._applyQuietly(binding, this._initialValues.get(binding));
        }
        this._isShowingBefore = this._afterValues.size > 0;
        this._refreshChanges();
    }

    private _showAfter(): void {
        for (const [binding, value] of this._afterValues) this._applyQuietly(binding, value);
        this._afterValues.clear();
        this._isShowingBefore = false;
        this._refreshChanges();
    }

    private _apply(values: DebugValuesFile): void {
        this._captureInitialValues();
        if (this._isShowingBefore) this._showAfter();
        const missing = new Set<string>();
        for (const [path, labels] of Object.entries(values)) {
            for (const label of Object.keys(labels)) missing.add(path + DebugValues._PATH_SEPARATOR + label);
        }
        for (const { binding, path, label } of this._getBindingEntries()) {
            const change = values[path]?.[label];
            if (!change) continue;
            this._applyQuietly(binding, change.to);
            this._editedBindings.add(binding);
            missing.delete(path + DebugValues._PATH_SEPARATOR + label);
        }
        this._refreshChanges();
        if (missing.size > 0) throw new Error(`[DebugValues]: no debug value for ${[...missing].join(', ')}`);
    }

    private _captureInitialValues(): void {
        for (const { binding } of this._getBindingEntries()) {
            if (this._initialValues.has(binding)) continue;
            this._initialValues.set(binding, this._getCurrentValue(binding));
        }
    }

    private _refreshChanges(): void {
        const entries = this._getBindingEntries();
        const changedEntries = entries.filter(({ binding }) => this._isChanged(binding));
        this._markChanges(entries, changedEntries);
        this._listChanges(changedEntries);
        const count = changedEntries.length;
        this._exportButton.title = `${DebugValues._EXPORT_TITLE} (${count})`;
        this._exportButton.disabled = count === 0;
        this._changesFolder.title = `${DebugValues._CHANGES_TITLE} (${count})`;
        this._compareButton.title = this._isShowingBefore
            ? DebugValues._SHOW_AFTER_TITLE
            : DebugValues._SHOW_BEFORE_TITLE;
        this._compareButton.disabled = count === 0;
        this._root.element.classList.toggle(DebugValues._SHOWING_BEFORE_CLASS_NAME, this._isShowingBefore);
    }

    private _markChanges(entries: DebugBindingEntry[], changedEntries: DebugBindingEntry[]): void {
        const changedBindings = new Set(changedEntries.map(({ binding }) => binding));
        const changedFolders = new Set(changedEntries.flatMap(({ folders }) => folders));
        for (const { binding, folders } of entries) {
            binding.element.classList.toggle(DebugValues._CHANGED_CLASS_NAME, changedBindings.has(binding));
            for (const folder of folders) {
                folder.element.classList.toggle(DebugValues._HAS_CHANGES_CLASS_NAME, changedFolders.has(folder));
            }
        }
    }

    private _listChanges(changedEntries: DebugBindingEntry[]): void {
        for (const button of this._changeButtons) button.dispose();
        this._changeButtons.length = 0;
        for (const entry of changedEntries) this._changeButtons.push(this._generateChangeButton(entry));
    }

    private _generateChangeButton({ binding, folders, path, label }: DebugBindingEntry): ButtonApi {
        const folderTitle = folders.at(-1)?.title ?? '';
        const before = this._formatValue(this._initialValues.get(binding));
        const after = this._formatValue(this._getAfterValue(binding));
        const button = this._changesFolder.addButton({
            label: folderTitle + DebugValues._CHANGE_LABEL_SEPARATOR + TextUtils.CamelCaseToSentence(label),
            title: before + DebugValues._CHANGE_VALUE_SEPARATOR + after,
        });
        button.element.title = `${path}${DebugValues._PATH_SEPARATOR}${label}: ${DebugValues._CHANGE_HINT}`;
        button.on('click', () => this._reset(binding));
        return button;
    }

    private _getChangedEntries(): DebugBindingEntry[] {
        return this._getBindingEntries().filter(({ binding }) => this._isChanged(binding));
    }

    private _isChanged(binding: InputBindingApi): boolean {
        if (!this._editedBindings.has(binding)) return false;
        const initialValue = JSON.stringify(this._initialValues.get(binding));
        return JSON.stringify(this._getAfterValue(binding)) !== initialValue;
    }

    private _getAfterValue(binding: InputBindingApi): unknown {
        if (this._afterValues.has(binding)) return this._afterValues.get(binding);
        return this._getCurrentValue(binding);
    }

    private _getCurrentValue(binding: InputBindingApi): unknown {
        return this._toFileValue(this._getBindingState(binding).value);
    }

    private _getBindingEntries(): DebugBindingEntry[] {
        const entries: DebugBindingEntry[] = [];
        this._collectBindingEntries(this._root, [], entries);
        return entries;
    }

    private _collectBindingEntries(folder: FolderApi, folders: FolderApi[], entries: DebugBindingEntry[]): void {
        const path = folders.map(({ title }) => title ?? '').join(DebugValues._PATH_SEPARATOR);
        const labelCounts = new Map<string, number>();
        for (const child of folder.children) {
            if (DebugBlades.IsFolder(child)) {
                if (child !== this._changesFolder) this._collectBindingEntries(child, [...folders, child], entries);
            } else if (this._isTracked(child)) {
                const baseLabel = child.label ?? child.key;
                const count = (labelCounts.get(baseLabel) ?? 0) + 1;
                labelCounts.set(baseLabel, count);
                const label = count > 1 ? `${baseLabel} (${count})` : baseLabel;
                entries.push({ binding: child, folders, path, label });
            }
        }
    }

    private _isInputOf(blade: BladeApi): boolean {
        return this._inputTarget instanceof Node && blade.element.contains(this._inputTarget);
    }

    private _isTracked(blade: BladeApi): blade is InputBindingApi {
        if (!DebugBlades.IsBinding(blade) || this._ignoredBlades.has(blade)) return false;
        return !this._getBindingState(blade).readonly;
    }

    private _applyQuietly(binding: InputBindingApi, value: unknown): void {
        this._isApplying = true;
        this._setBindingValue(binding, value);
        this._isApplying = false;
    }

    private _setBindingValue(binding: InputBindingApi, value: unknown): void {
        const state = binding.exportState();
        const bindingState = this._getBindingState(binding);
        const isColor = bindingState.value instanceof Color && typeof value === 'string';
        binding.importState({ ...state, binding: { ...bindingState, value: isColor ? new Color(value) : value } });
    }

    private _getBindingState(binding: InputBindingApi): DebugBindingState {
        return binding.exportState().binding as DebugBindingState;
    }

    private _toFileValue(value: unknown): unknown {
        if (value instanceof Color) return `#${value.getHexString()}`;
        if (typeof value === 'number') {
            return Math.round(value * DebugValues._NUMBER_PRECISION) / DebugValues._NUMBER_PRECISION;
        }
        if (typeof value === 'object') return structuredClone(value);
        return value;
    }

    private _formatValue(value: unknown): string {
        if (typeof value === 'string') return value;
        return String(JSON.stringify(value));
    }

    private _download(content: string): void {
        const url = URL.createObjectURL(new Blob([content], { type: DebugValues._FILE_TYPE }));
        const link = document.createElement('a');
        link.href = url;
        link.download = DebugValues._FILE_NAME;
        link.click();
        URL.revokeObjectURL(url);
    }

    private async _readFile(file: File): Promise<void> {
        this._apply(JSON.parse(await file.text()) as DebugValuesFile);
    }

    public setupDebug(folder: FolderApi): void {
        this._exportButton = folder.addButton({ title: DebugValues._EXPORT_TITLE });
        this._exportButton.on('click', () => this.export());
        folder.addButton({ title: DebugValues._IMPORT_TITLE }).on('click', () => this.import());
        this._changesFolder = folder.addFolder({ title: DebugValues._CHANGES_TITLE, expanded: false });
        this._compareButton = this._changesFolder.addButton({ title: DebugValues._SHOW_BEFORE_TITLE });
        this._compareButton.on('click', () => this.toggleBefore());
        this._changesFolder.addButton({ title: DebugValues._RESET_ALL_TITLE }).on('click', () => this.resetAll());
        this._refreshChanges();
    }

    private readonly _onChange = (e: TpChangeEvent<unknown, BladeApi>): void => {
        if (this._isApplying || !this._isTracked(e.target) || !this._isInputOf(e.target)) return;
        this._editedBindings.add(e.target);
        if (this._isShowingBefore) {
            this._afterValues.delete(e.target);
            this._showAfter();
        } else if (e.last) {
            this._refreshChanges();
        }
    };

    private readonly _onPanelInput = (e: Event): void => {
        this._inputTarget = e.target;
        this._captureInitialValues();
    };

    private readonly _onFileChange = (): void => {
        const file = this._fileInput.files?.[0];
        if (file) void this._readFile(file);
    };
}

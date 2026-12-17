import { DomEvent } from '@benjos/spices';
import { Color } from 'three';
import type { BladeApi, FolderApi, InputBindingApi, TpChangeEvent } from 'tweakpane';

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

    private readonly _root: FolderApi;
    private readonly _initialValues = new Map<BladeApi, unknown>();
    private readonly _changedBindings = new Set<BladeApi>();
    private readonly _fileInput: HTMLInputElement;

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

    public export(): void {
        const values: DebugValuesFile = {};
        for (const { binding, path, label } of this._getBindingEntries()) {
            if (!this._changedBindings.has(binding)) continue;
            if (!values[path]) values[path] = {};
            const change: DebugValueChange = {
                from: this._initialValues.get(binding) ?? null,
                to: this._toFileValue(this._getBindingState(binding).value),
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

    private _apply(values: DebugValuesFile): void {
        this._captureInitialValues();
        const missing = new Set<string>();
        for (const [path, labels] of Object.entries(values)) {
            for (const label of Object.keys(labels)) missing.add(path + DebugValues._PATH_SEPARATOR + label);
        }
        for (const { binding, path, label } of this._getBindingEntries()) {
            const change = values[path]?.[label];
            if (!change) continue;
            this._setBindingValue(binding, change.to);
            missing.delete(path + DebugValues._PATH_SEPARATOR + label);
        }
        if (missing.size > 0) throw new Error(`[DebugValues]: no debug value for ${[...missing].join(', ')}`);
    }

    private _captureInitialValues(): void {
        for (const { binding } of this._getBindingEntries()) {
            if (this._initialValues.has(binding)) continue;
            this._initialValues.set(binding, this._toFileValue(this._getBindingState(binding).value));
        }
    }

    private _getBindingEntries(): DebugBindingEntry[] {
        const entries: DebugBindingEntry[] = [];
        this._collectBindingEntries(this._root, [], entries);
        return entries;
    }

    private _collectBindingEntries(folder: FolderApi, titles: string[], entries: DebugBindingEntry[]): void {
        const path = titles.join(DebugValues._PATH_SEPARATOR);
        const labelCounts = new Map<string, number>();
        for (const child of folder.children) {
            if (this._isFolder(child)) {
                this._collectBindingEntries(child, [...titles, child.title ?? ''], entries);
            } else if (this._isBinding(child) && !this._getBindingState(child).readonly) {
                const baseLabel = child.label ?? child.key;
                const count = (labelCounts.get(baseLabel) ?? 0) + 1;
                labelCounts.set(baseLabel, count);
                const label = count > 1 ? `${baseLabel} (${count})` : baseLabel;
                entries.push({ binding: child, path, label });
            }
        }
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

    private _isFolder(blade: BladeApi): blade is FolderApi {
        return 'children' in blade;
    }

    private _isBinding(blade: BladeApi): blade is InputBindingApi {
        return 'key' in blade;
    }

    private readonly _onChange = (e: TpChangeEvent<unknown, BladeApi>): void => {
        this._changedBindings.add(e.target);
    };

    private readonly _onPanelInput = (): void => {
        this._captureInitialValues();
    };

    private readonly _onFileChange = (): void => {
        const file = this._fileInput.files?.[0];
        if (file) void this._readFile(file);
    };
}

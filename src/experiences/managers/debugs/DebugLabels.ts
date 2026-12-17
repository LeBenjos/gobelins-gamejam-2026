import TextUtils from '@/utils/TextUtils';
import { DomEvent } from '@benjos/spices';
import type { BladeApi, FolderApi, InputBindingApi } from 'tweakpane';
import DebugBlades from './DebugBlades';

export default class DebugLabels {
    private static readonly _LABEL_SELECTOR: string = ':scope > .tp-lblv_l';

    private readonly _root: FolderApi;
    private readonly _readableBlades = new WeakSet<BladeApi>();

    constructor(root: FolderApi) {
        this._root = root;
    }

    public init(): void {
        this._addCallbacks();
        this._makeReadable(this._root);
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        this._root.element.addEventListener(DomEvent.POINTER_DOWN, this._onPanelPointerDown, true);
    }

    private _removeCallbacks(): void {
        this._root.element.removeEventListener(DomEvent.POINTER_DOWN, this._onPanelPointerDown, true);
    }

    private _makeReadable(folder: FolderApi): void {
        for (const child of folder.children) {
            if (DebugBlades.IsFolder(child)) this._makeReadable(child);
            else if (DebugBlades.IsBinding(child) && !this._readableBlades.has(child)) this._makeLabelReadable(child);
        }
    }

    private _makeLabelReadable(binding: InputBindingApi): void {
        this._readableBlades.add(binding);
        const labelElement = binding.element.querySelector(DebugLabels._LABEL_SELECTOR);
        if (labelElement && binding.label) labelElement.textContent = TextUtils.CamelCaseToSentence(binding.label);
    }

    private readonly _onPanelPointerDown = (): void => {
        this._makeReadable(this._root);
    };
}

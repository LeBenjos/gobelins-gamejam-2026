import TextUtils from '@/utils/TextUtils';
import type { FolderApi } from 'tweakpane';

export interface ScreenStyleRange {
    min: number;
    max: number;
    step: number;
}

export type ScreenStyleParams = Record<string, string | number>;

export default class ScreenStyle<T extends ScreenStyleParams> {
    private static readonly _DETAILS_TITLE: string = 'Details';
    private static readonly _PROPERTY_PREFIX: string = '--';
    private static readonly _WORD_BOUNDARY: RegExp = /([a-z0-9])([A-Z])/g;

    private readonly _target: HTMLElement;
    private readonly _params: T;
    private readonly _ranges: Partial<Record<keyof T, ScreenStyleRange>>;

    constructor(target: HTMLElement, defaults: T, ranges: Partial<Record<keyof T, ScreenStyleRange>> = {}) {
        this._target = target;
        this._params = { ...defaults };
        this._ranges = ranges;
        this._apply();
    }

    private static _ToPropertyName(key: string): string {
        return ScreenStyle._PROPERTY_PREFIX + key.replace(ScreenStyle._WORD_BOUNDARY, '$1-$2').toLowerCase();
    }

    private _apply(): void {
        for (const key of Object.keys(this._params)) this._applyKey(key);
    }

    private _applyKey(key: string): void {
        this._target.style.setProperty(ScreenStyle._ToPropertyName(key), String(this._params[key]));
    }

    public setupDebug(folder: FolderApi, detailKeys: readonly (keyof T & string)[] = []): void {
        const keys = Object.keys(this._params) as (keyof T & string)[];
        for (const key of keys.filter((candidate) => !detailKeys.includes(candidate))) this._addBinding(folder, key);
        if (detailKeys.length === 0) return;
        const detailsFolder = folder.addFolder({ title: ScreenStyle._DETAILS_TITLE, expanded: false });
        for (const key of detailKeys) this._addBinding(detailsFolder, key);
    }

    private _addBinding(folder: FolderApi, key: keyof T & string): void {
        folder
            .addBinding(this._params, key, { label: TextUtils.CamelCaseToSentence(key), ...this._ranges[key] })
            .on('change', () => this._applyKey(key));
    }

    public get params(): Readonly<T> {
        return this._params;
    }
}

import type { IconId } from '@/constants/IconId';
import IconRegistry from '@/registries/IconRegistry';
import { DomUtils } from '@benjos/cookware';
import markup from './IconHTMLComponent.html?raw';
import './IconHTMLComponent.scss';

export default class IconHTMLComponent {
    public static readonly SELECTOR: string = '[data-icon-id]';

    private readonly _htmlElement: HTMLImageElement;
    private _iconId: IconId;

    constructor(htmlElement: HTMLImageElement) {
        this._htmlElement = htmlElement;
        this._iconId = this._readIconId();
        this._applyIconId();
    }

    public static Create(iconId: IconId): IconHTMLComponent {
        const htmlElement = DomUtils.CreateElement(markup, HTMLImageElement);
        htmlElement.dataset.iconId = iconId;
        return new IconHTMLComponent(htmlElement);
    }

    private _readIconId(): IconId {
        const iconId = this._htmlElement.dataset.iconId ?? '';
        if (!IconRegistry.has(iconId)) throw new Error(`[IconHTMLComponent]: unknown icon '${iconId}'`);
        return iconId;
    }

    private _applyIconId(): void {
        this._htmlElement.dataset.iconId = this._iconId;
        this._htmlElement.src = IconRegistry.get(this._iconId).path;
    }

    public setIconId(iconId: IconId): void {
        if (iconId === this._iconId) return;
        this._iconId = iconId;
        this._applyIconId();
    }

    public get iconId(): IconId {
        return this._iconId;
    }

    public get htmlElement(): HTMLImageElement {
        return this._htmlElement;
    }
}

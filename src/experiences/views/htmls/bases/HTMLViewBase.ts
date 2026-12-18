import type { HTMLLayerId } from '@/constants/HTMLLayerId';
import type { HTMLViewId } from '@/constants/ViewId';
import ControlHTMLComponent from '@/views/htmls/components/ControlHTMLComponent';
import IconHTMLComponent from '@/views/htmls/components/IconHTMLComponent';
import VideoHTMLComponent from '@/views/htmls/components/VideoHTMLComponent';
import './HTMLViewBase.scss';

export default abstract class HTMLViewBase {
    private static readonly _SHOW_CLASS_NAME: string = 'show';
    private static readonly _FADE_PROPERTY: string = 'opacity';

    private readonly _viewId: HTMLViewId;
    private readonly _layerId: HTMLLayerId;
    protected readonly _htmlElement: HTMLDivElement;
    protected readonly _icons: readonly IconHTMLComponent[];
    protected readonly _controls: readonly ControlHTMLComponent[];
    protected readonly _videos: readonly VideoHTMLComponent[];

    constructor(viewId: HTMLViewId, layerId: HTMLLayerId, htmlElement: HTMLDivElement) {
        this._viewId = viewId;
        this._layerId = layerId;
        this._htmlElement = htmlElement;
        this._icons = this._generateIcons();
        this._controls = this._generateControls();
        this._videos = this._generateVideos();
    }

    private _generateIcons(): IconHTMLComponent[] {
        return Array.from(this._htmlElement.querySelectorAll(IconHTMLComponent.SELECTOR), (element) => {
            if (!(element instanceof HTMLImageElement)) {
                throw new Error(`[HTMLViewBase]: icon in '${this._viewId}' must be an <img>`);
            }
            return new IconHTMLComponent(element);
        });
    }

    private _generateControls(): ControlHTMLComponent[] {
        return Array.from(this._htmlElement.querySelectorAll(ControlHTMLComponent.SELECTOR), (element) => {
            if (!(element instanceof HTMLElement)) {
                throw new Error(`[HTMLViewBase]: control in '${this._viewId}' must be an HTML element`);
            }
            return new ControlHTMLComponent(element);
        });
    }

    private _generateVideos(): VideoHTMLComponent[] {
        return Array.from(this._htmlElement.querySelectorAll(VideoHTMLComponent.SELECTOR), (element) => {
            if (!(element instanceof HTMLVideoElement)) {
                throw new Error(`[HTMLViewBase]: video in '${this._viewId}' must be a <video>`);
            }
            return new VideoHTMLComponent(element);
        });
    }

    public init(): void {
        this.reset();
        for (const video of this._videos) video.play();
    }

    public reset(): void {
        for (const video of this._videos) video.stop();
    }

    public async show(): Promise<void> {
        this._htmlElement.classList.add(HTMLViewBase._SHOW_CLASS_NAME);
        await this._waitForFade();
    }

    public async hide(): Promise<void> {
        this._htmlElement.classList.remove(HTMLViewBase._SHOW_CLASS_NAME);
        await this._waitForFade();
    }

    private async _waitForFade(): Promise<void> {
        const fades = this._htmlElement
            .getAnimations()
            .filter(
                (animation) =>
                    animation instanceof CSSTransition && animation.transitionProperty === HTMLViewBase._FADE_PROPERTY
            );
        await Promise.allSettled(fades.map((fade) => fade.finished));
    }

    public get viewId(): HTMLViewId {
        return this._viewId;
    }

    public get layerId(): HTMLLayerId {
        return this._layerId;
    }

    public get htmlElement(): HTMLDivElement {
        return this._htmlElement;
    }
}

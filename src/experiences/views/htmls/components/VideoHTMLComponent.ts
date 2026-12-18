import type { VideoId } from '@/constants/VideoId';
import VideoRegistry from '@/registries/VideoRegistry';
import { DomUtils } from '@benjos/cookware';
import markup from './VideoHTMLComponent.html?raw';
import './VideoHTMLComponent.scss';

export default class VideoHTMLComponent {
    public static readonly SELECTOR: string = '[data-video-id]';
    private static readonly _ABORT_ERROR_NAME: string = 'AbortError';
    private static readonly _NO_LOOP_VALUE: string = 'false';

    private readonly _htmlElement: HTMLVideoElement;
    private _videoId: VideoId;

    constructor(htmlElement: HTMLVideoElement) {
        this._htmlElement = htmlElement;
        this._videoId = this._readVideoId();
        this._setupElement();
        this._applyVideoId();
        this.setIsLooping(this._readIsLooping());
    }

    public static Create(videoId: VideoId, isLooping = true): VideoHTMLComponent {
        const htmlElement = DomUtils.CreateElement(markup, HTMLVideoElement);
        htmlElement.dataset.videoId = videoId;
        htmlElement.dataset.videoLoop = String(isLooping);
        return new VideoHTMLComponent(htmlElement);
    }

    private _readVideoId(): VideoId {
        const videoId = this._htmlElement.dataset.videoId ?? '';
        if (!VideoRegistry.has(videoId)) throw new Error(`[VideoHTMLComponent]: unknown video '${videoId}'`);
        return videoId;
    }

    private _readIsLooping(): boolean {
        return this._htmlElement.dataset.videoLoop !== VideoHTMLComponent._NO_LOOP_VALUE;
    }

    private _setupElement(): void {
        this._htmlElement.muted = true;
        this._htmlElement.playsInline = true;
        this._htmlElement.preload = 'auto';
    }

    private _applyVideoId(): void {
        this._htmlElement.dataset.videoId = this._videoId;
        this._htmlElement.src = VideoRegistry.get(this._videoId).path;
    }

    public setVideoId(videoId: VideoId): void {
        if (videoId === this._videoId) return;
        this._videoId = videoId;
        this._applyVideoId();
    }

    public setIsMuted(isMuted: boolean): void {
        this._htmlElement.muted = isMuted;
    }

    public setIsLooping(isLooping: boolean): void {
        this._htmlElement.loop = isLooping;
        this._htmlElement.dataset.videoLoop = String(isLooping);
    }

    public play(): void {
        if (this._htmlElement.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) this._htmlElement.load();
        this._htmlElement.currentTime = 0;
        this._htmlElement.play().catch(this._onPlayError);
    }

    public stop(): void {
        this._htmlElement.pause();
        this._htmlElement.currentTime = 0;
    }

    private readonly _onPlayError = (error: unknown): void => {
        if (error instanceof DOMException && error.name === VideoHTMLComponent._ABORT_ERROR_NAME) return;
        throw error;
    };

    public get videoId(): VideoId {
        return this._videoId;
    }

    public get isMuted(): boolean {
        return this._htmlElement.muted;
    }

    public get isLooping(): boolean {
        return this._htmlElement.loop;
    }

    public get htmlElement(): HTMLVideoElement {
        return this._htmlElement;
    }
}

import { GameState } from '@/constants/GameState';
import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { VideoId } from '@/constants/VideoId';
import { ViewId } from '@/constants/ViewId';
import GameManager from '@/managers/GameManager';
import GameModel from '@/models/GameModel';
import VideoHTMLComponent from '@/views/htmls/components/VideoHTMLComponent';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import { DomEvent } from '@benjos/spices';
import markup from './CutsceneHTMLView.html?raw';
import './CutsceneHTMLView.scss';

export default class CutsceneHTMLView extends HTMLViewBase {
    private static readonly _PICTURE_SELECTOR: string = '.cutscene-picture';
    private static readonly _VIDEO_CLASS_NAME: string = 'cutscene-video';
    private static readonly _VIDEO_IDS: ReadonlyMap<GameState, VideoId> = new Map<GameState, VideoId>([
        [GameState.INTRO, VideoId.CUTSCENE_INTRO],
        [GameState.OUTRO, VideoId.CUTSCENE_OUTRO],
    ]);

    private readonly _video: VideoHTMLComponent;

    constructor() {
        super(ViewId.HTML_CUTSCENE, HTMLLayerId.UI_2, DomUtils.CreateElement(markup, HTMLDivElement));
        this._video = this._generateVideo();
    }

    private _generateVideo(): VideoHTMLComponent {
        const video = VideoHTMLComponent.Create(VideoId.CUTSCENE_INTRO, false);
        video.setIsMuted(false);
        video.htmlElement.classList.add(CutsceneHTMLView._VIDEO_CLASS_NAME);
        DomUtils.GetElement(this._htmlElement, CutsceneHTMLView._PICTURE_SELECTOR, HTMLDivElement).appendChild(
            video.htmlElement
        );
        return video;
    }

    public override init(): void {
        this.reset();
        super.init();
        const videoId = CutsceneHTMLView._VIDEO_IDS.get(GameModel.state);
        if (!videoId) throw new Error(`[CutsceneHTMLView]: no cutscene for the state '${GameModel.state}'`);
        this._video.setVideoId(videoId);
        this._video.play();
        this._addCallbacks();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
        this._video.stop();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        this._video.htmlElement.addEventListener(DomEvent.ENDED, this._onVideoEnded);
    }

    private _removeCallbacks(): void {
        this._video.htmlElement.removeEventListener(DomEvent.ENDED, this._onVideoEnded);
    }

    private readonly _onVideoEnded = (): void => {
        GameManager.endCutscene();
    };
}

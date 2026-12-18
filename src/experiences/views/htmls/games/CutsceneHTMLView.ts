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

interface CutsceneData {
    videoId: VideoId;
    cta: string;
}

export default class CutsceneHTMLView extends HTMLViewBase {
    private static readonly _PICTURE_SELECTOR: string = '.cutscene-picture';
    private static readonly _CTA_SELECTOR: string = '.cutscene-cta';
    private static readonly _VIDEO_CLASS_NAME: string = 'cutscene-video';
    private static readonly _CUTSCENES: ReadonlyMap<GameState, Readonly<CutsceneData>> = new Map<
        GameState,
        Readonly<CutsceneData>
    >([
        [GameState.INTRO, { videoId: VideoId.CUTSCENE_INTRO, cta: 'Commencer' }],
        [GameState.OUTRO, { videoId: VideoId.CUTSCENE_OUTRO, cta: 'Continuer' }],
    ]);

    private readonly _cta: HTMLSpanElement;
    private readonly _video: VideoHTMLComponent;

    constructor() {
        super(ViewId.HTML_CUTSCENE, HTMLLayerId.UI_2, DomUtils.CreateElement(markup, HTMLDivElement));
        this._cta = DomUtils.GetElement(this._htmlElement, CutsceneHTMLView._CTA_SELECTOR, HTMLSpanElement);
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
        const cutscene = CutsceneHTMLView._CUTSCENES.get(GameModel.state);
        if (!cutscene) throw new Error(`[CutsceneHTMLView]: no cutscene for the state '${GameModel.state}'`);
        this._cta.textContent = cutscene.cta;
        this._video.setVideoId(cutscene.videoId);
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

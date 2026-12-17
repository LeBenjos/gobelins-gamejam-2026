import { DebugSectionId } from '@/constants/DebugSectionId';
import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import DebugManager from '@/managers/DebugManager';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import ScreenStyle from '@/views/htmls/bases/ScreenStyle';
import { DomUtils } from '@benjos/cookware';
import gsap from 'gsap';
import markup from './GameOverHTMLView.html?raw';
import './GameOverHTMLView.scss';

export default class GameOverHTMLView extends HTMLViewBase {
    private static readonly _FADE_SELECTOR: string = '.game-over-fade';
    private static readonly _FADE_DELAY: number = 3.8;
    private static readonly _FADE_DURATION: number = 1.5;
    private static readonly _FOLDER_TITLE: string = 'Screen';
    private static readonly _DEFAULT_PARAMS = {
        gameOverBackdropStrength: 0.85,
        gameOverTitleSize: 3.25,
        gameOverSubtitleSize: 0.85,
        gameOverFadeOpacity: 0.85,
        gameOverBackdropHeight: 45,
        gameOverGap: 0.75,
        gameOverBottomMargin: 10,
    };
    private static readonly _DETAIL_KEYS: (keyof typeof GameOverHTMLView._DEFAULT_PARAMS)[] = [
        'gameOverBackdropHeight',
        'gameOverGap',
        'gameOverBottomMargin',
    ];

    private readonly _fade: HTMLDivElement;
    private readonly _style: ScreenStyle<typeof GameOverHTMLView._DEFAULT_PARAMS>;

    constructor() {
        super(ViewId.HTML_GAME_OVER, HTMLLayerId.UI_2, DomUtils.CreateElement(markup, HTMLDivElement));
        this._fade = DomUtils.GetElement(this._htmlElement, GameOverHTMLView._FADE_SELECTOR, HTMLDivElement);
        this._style = this._generateStyle();
        if (DebugManager.isActive) this._setupDebug();
    }

    private _generateStyle(): ScreenStyle<typeof GameOverHTMLView._DEFAULT_PARAMS> {
        return new ScreenStyle(this._htmlElement, GameOverHTMLView._DEFAULT_PARAMS, {
            gameOverBackdropStrength: { min: 0, max: 1, step: 0.01 },
            gameOverTitleSize: { min: 1, max: 8, step: 0.05 },
            gameOverSubtitleSize: { min: 0.5, max: 3, step: 0.05 },
            gameOverFadeOpacity: { min: 0, max: 1, step: 0.01 },
            gameOverBackdropHeight: { min: 0, max: 100, step: 1 },
            gameOverGap: { min: 0, max: 4, step: 0.05 },
            gameOverBottomMargin: { min: 0, max: 40, step: 0.5 },
        });
    }

    public override init(): void {
        this.reset();
        super.init();
        gsap.to(this._fade, {
            opacity: this._style.params.gameOverFadeOpacity,
            delay: GameOverHTMLView._FADE_DELAY,
            duration: GameOverHTMLView._FADE_DURATION,
        });
    }

    public override reset(): void {
        super.reset();
        gsap.killTweensOf(this._fade);
        this._fade.style.opacity = '0';
    }

    private _setupDebug(): void {
        const folder = DebugManager.getSectionFolder(DebugSectionId.SHIPWRECK, GameOverHTMLView._FOLDER_TITLE);
        this._style.setupDebug(folder, GameOverHTMLView._DETAIL_KEYS);
    }
}

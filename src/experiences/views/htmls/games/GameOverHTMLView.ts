import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import gsap from 'gsap';
import markup from './GameOverHTMLView.html?raw';
import './GameOverHTMLView.scss';

export default class GameOverHTMLView extends HTMLViewBase {
    private static readonly _FADE_SELECTOR: string = '.game-over-fade';
    private static readonly _FADE_OPACITY: number = 0.85;
    private static readonly _FADE_DELAY: number = 0.25;
    private static readonly _FADE_DURATION: number = 0.8;

    private readonly _fade: HTMLDivElement;

    constructor() {
        super(ViewId.HTML_GAME_OVER, HTMLLayerId.UI_2, DomUtils.CreateElement(markup, HTMLDivElement));
        this._fade = DomUtils.GetElement(this._htmlElement, GameOverHTMLView._FADE_SELECTOR, HTMLDivElement);
    }

    public override init(): void {
        this.reset();
        super.init();
        gsap.to(this._fade, {
            opacity: GameOverHTMLView._FADE_OPACITY,
            delay: GameOverHTMLView._FADE_DELAY,
            duration: GameOverHTMLView._FADE_DURATION,
        });
    }

    public override reset(): void {
        super.reset();
        gsap.killTweensOf(this._fade);
        this._fade.style.opacity = '0';
    }
}

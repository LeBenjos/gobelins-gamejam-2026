import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import GameModel from '@/models/GameModel';
import GameOverTextRegistry from '@/registries/GameOverTextRegistry';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import markup from './GameOverHTMLView.html?raw';
import './GameOverHTMLView.scss';

export default class GameOverHTMLView extends HTMLViewBase {
    private static readonly _HEADER_SELECTOR: string = '.game-over-header';
    private static readonly _TITLE_SELECTOR: string = '.game-over-title';
    private static readonly _PARAGRAPH_SELECTOR: string = '.game-over-paragraph';

    private readonly _header: HTMLParagraphElement;
    private readonly _title: HTMLHeadingElement;
    private readonly _paragraph: HTMLParagraphElement;

    constructor() {
        super(ViewId.HTML_GAME_OVER, HTMLLayerId.UI_2, DomUtils.CreateElement(markup, HTMLDivElement));
        this._header = DomUtils.GetElement(this._htmlElement, GameOverHTMLView._HEADER_SELECTOR, HTMLParagraphElement);
        this._title = DomUtils.GetElement(this._htmlElement, GameOverHTMLView._TITLE_SELECTOR, HTMLHeadingElement);
        this._paragraph = DomUtils.GetElement(
            this._htmlElement,
            GameOverHTMLView._PARAGRAPH_SELECTOR,
            HTMLParagraphElement
        );
    }

    public override init(): void {
        this.reset();
        super.init();
        const text = GameOverTextRegistry.get(GameModel.gameOverTextId);
        this._header.textContent = text.header;
        this._title.textContent = text.title;
        this._paragraph.textContent = text.paragraph;
    }
}

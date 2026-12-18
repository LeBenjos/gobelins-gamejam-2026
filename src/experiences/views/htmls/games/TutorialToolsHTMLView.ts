import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import markup from './TutorialToolsHTMLView.html?raw';
import './TutorialToolsHTMLView.scss';

export default class TutorialToolsHTMLView extends HTMLViewBase {
    constructor() {
        super(ViewId.HTML_TUTORIAL_TOOLS, HTMLLayerId.UI_3, DomUtils.CreateElement(markup, HTMLDivElement));
    }
}

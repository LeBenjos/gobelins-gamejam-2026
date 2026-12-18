import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import markup from './TutorialScoutHTMLView.html?raw';
import './TutorialScoutHTMLView.scss';

export default class TutorialScoutHTMLView extends HTMLViewBase {
    constructor() {
        super(ViewId.HTML_TUTORIAL_SCOUT, HTMLLayerId.UI_3, DomUtils.CreateElement(markup, HTMLDivElement));
    }
}

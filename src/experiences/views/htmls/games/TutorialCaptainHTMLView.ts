import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import markup from './TutorialCaptainHTMLView.html?raw';
import './TutorialCaptainHTMLView.scss';

export default class TutorialCaptainHTMLView extends HTMLViewBase {
    constructor() {
        super(ViewId.HTML_TUTORIAL_CAPTAIN, HTMLLayerId.UI_3, DomUtils.CreateElement(markup, HTMLDivElement));
    }
}

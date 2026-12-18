import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import markup from './TutorialSetupHTMLView.html?raw';
import './TutorialSetupHTMLView.scss';

export default class TutorialSetupHTMLView extends HTMLViewBase {
    constructor() {
        super(ViewId.HTML_TUTORIAL_SETUP, HTMLLayerId.UI_3, DomUtils.CreateElement(markup, HTMLDivElement));
    }
}

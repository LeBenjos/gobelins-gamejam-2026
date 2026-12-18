import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import markup from './PitchHTMLView.html?raw';
import './PitchHTMLView.scss';

export default class PitchHTMLView extends HTMLViewBase {
    constructor() {
        super(ViewId.HTML_PITCH, HTMLLayerId.UI_3, DomUtils.CreateElement(markup, HTMLDivElement));
    }
}

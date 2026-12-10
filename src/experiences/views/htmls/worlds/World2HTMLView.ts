import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import markup from './World2HTMLView.html?raw';
import './World2HTMLView.scss';

export default class World2HTMLView extends HTMLViewBase {
    constructor() {
        super(ViewId.HTML_WORLD_2, HTMLLayerId.UI_1, DomUtils.CreateElement(markup, HTMLDivElement));
    }
}

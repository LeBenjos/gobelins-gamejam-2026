import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import markup from './World1HTMLView.html?raw';
import './World1HTMLView.scss';

export default class World1HTMLView extends HTMLViewBase {
    constructor() {
        super(ViewId.HTML_WORLD_1, HTMLLayerId.UI_1, DomUtils.CreateElement(markup, HTMLDivElement));
    }
}

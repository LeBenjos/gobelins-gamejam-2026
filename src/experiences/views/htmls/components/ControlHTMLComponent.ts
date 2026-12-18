import type { ControlId } from '@/constants/ControlId';
import type { IconId } from '@/constants/IconId';
import { InputDevice } from '@/constants/InputDevice';
import ControlRegistry from '@/registries/ControlRegistry';
import IconHTMLComponent from '@/views/htmls/components/IconHTMLComponent';
import './ControlHTMLComponent.scss';

export default class ControlHTMLComponent {
    public static readonly SELECTOR: string = '[data-control-id]';
    private static readonly _DEVICES_SEPARATOR: string = ' ';

    private readonly _htmlElement: HTMLElement;
    private readonly _controlId: ControlId;

    constructor(htmlElement: HTMLElement) {
        this._htmlElement = htmlElement;
        this._controlId = this._readControlId();
        this._appendIcons();
    }

    private _readControlId(): ControlId {
        const controlId = this._htmlElement.dataset.controlId ?? '';
        if (!ControlRegistry.has(controlId)) throw new Error(`[ControlHTMLComponent]: unknown control '${controlId}'`);
        return controlId;
    }

    private _appendIcons(): void {
        const control = ControlRegistry.get(this._controlId);
        const devicesByIconId = new Map<IconId, InputDevice[]>();
        for (const device of Object.values(InputDevice)) {
            const devices = devicesByIconId.get(control[device]) ?? [];
            devices.push(device);
            devicesByIconId.set(control[device], devices);
        }
        for (const [iconId, devices] of devicesByIconId) {
            const icon = IconHTMLComponent.Create(iconId);
            icon.htmlElement.dataset.devices = devices.join(ControlHTMLComponent._DEVICES_SEPARATOR);
            this._htmlElement.appendChild(icon.htmlElement);
        }
    }
}

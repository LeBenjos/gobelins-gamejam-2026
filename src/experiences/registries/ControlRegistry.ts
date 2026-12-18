import { ControlId } from '@/constants/ControlId';
import { IconId } from '@/constants/IconId';
import { InputDevice } from '@/constants/InputDevice';

export type ControlData = Record<InputDevice, IconId>;

class ControlRegistry {
    private readonly _controls = new Map<ControlId, Readonly<ControlData>>();

    public init(): void {
        this._add(ControlId.CONTINUE, {
            [InputDevice.CONTROLLER]: IconId.BUTTON_A,
            [InputDevice.GAMEPAD]: IconId.BUTTON_A,
            [InputDevice.KEYBOARD]: IconId.KEY_ENTER,
            [InputDevice.MACHINE]: IconId.BUTTON_A,
        });
        this._add(ControlId.SKIP, {
            [InputDevice.CONTROLLER]: IconId.BUTTON_X,
            [InputDevice.GAMEPAD]: IconId.GAMEPAD_B,
            [InputDevice.KEYBOARD]: IconId.KEY_SPACE,
            [InputDevice.MACHINE]: IconId.BUTTON_X,
        });
    }

    private _add(id: ControlId, data: ControlData): void {
        if (this._controls.has(id)) throw new Error(`[ControlRegistry]: Control '${id}' is already registered`);
        this._controls.set(id, data);
    }

    public get(id: ControlId): Readonly<ControlData> {
        const control = this._controls.get(id);
        if (!control) throw new Error(`[ControlRegistry]: Control '${id}' is not registered`);
        return control;
    }

    public has(id: string): id is ControlId {
        return this._controls.has(id as ControlId);
    }
}

export default new ControlRegistry();

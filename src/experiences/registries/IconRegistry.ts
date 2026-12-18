import { IconId } from '@/constants/IconId';
import { AssetUtils } from '@benjos/cookware';

export interface IconData {
    path: string;
}

class IconRegistry {
    private readonly _icons = new Map<IconId, Readonly<IconData>>();

    public init(): void {
        this._add(IconId.BUTTON_A, 'icons/button-a.svg');
        this._add(IconId.BUTTON_X, 'icons/button-x.svg');
        this._add(IconId.CELL_EMPTY, 'icons/cell-empty.svg');
        this._add(IconId.CELL_FILL, 'icons/cell-fill.svg');
        this._add(IconId.CELL_FILL_DYING, 'icons/cell-fill-dying.svg');
        this._add(IconId.CONTROLLER, 'icons/controller.svg');
        this._add(IconId.GAMEPAD_B, 'icons/gamepad-b.svg');
        this._add(IconId.GAMEPAD_LS, 'icons/gamepad-ls.svg');
        this._add(IconId.GAMEPAD_RS, 'icons/gamepad-rs.svg');
        this._add(IconId.GAMEPAD_RT, 'icons/gamepad-rt.svg');
        this._add(IconId.KEY_A, 'icons/key-a.svg');
        this._add(IconId.KEY_D, 'icons/key-d.svg');
        this._add(IconId.KEY_E, 'icons/key-e.svg');
        this._add(IconId.KEY_ENTER, 'icons/key-enter.svg');
        this._add(IconId.KEY_Q, 'icons/key-q.svg');
        this._add(IconId.KEY_S, 'icons/key-s.svg');
        this._add(IconId.KEY_SPACE, 'icons/key-space.svg');
        this._add(IconId.KEY_Z, 'icons/key-z.svg');
        this._add(IconId.MOUSE, 'icons/mouse.svg');
        this._add(IconId.MOUSE_LEFT, 'icons/mouse-left.svg');
    }

    private _add(id: IconId, path: string): void {
        if (this._icons.has(id)) throw new Error(`[IconRegistry]: Icon '${id}' is already registered`);
        this._icons.set(id, { path: AssetUtils.GetPath(path) });
    }

    public get(id: IconId): Readonly<IconData> {
        const icon = this._icons.get(id);
        if (!icon) throw new Error(`[IconRegistry]: Icon '${id}' is not registered`);
        return icon;
    }

    public has(id: string): id is IconId {
        return this._icons.has(id as IconId);
    }
}

export default new IconRegistry();

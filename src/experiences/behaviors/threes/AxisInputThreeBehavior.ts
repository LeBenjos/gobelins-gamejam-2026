import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import { AxisButtonKey } from '@/constants/AxisButtonKey';
import { AxisGamepadId } from '@/constants/AxisGamepadId';
import AxisManager from '@/managers/AxisManager';
import { MathUtils, type BufferGeometry, type Mesh, type MeshStandardMaterial, type Vector3 } from 'three';
import type { FolderApi } from 'tweakpane';

interface AxisInputParams {
    moveSpeed: number;
    jumpSpeed: number;
}

export default class AxisInputThreeBehavior extends ThreeBehaviorBase<Mesh<BufferGeometry, MeshStandardMaterial>> {
    private static readonly _FORWARD_GAMEPAD_ID: AxisGamepadId = AxisGamepadId.GAMEPAD_1;
    private static readonly _SIDE_GAMEPAD_ID: AxisGamepadId = AxisGamepadId.GAMEPAD_2;
    private static readonly _MOVE_LIMIT: number = 2.5;
    private static readonly _GRAVITY: number = 15;
    private static readonly _DEFAULT_COLOR: number = 0xffffff;
    private static readonly _BUTTON_COLORS: Record<AxisButtonKey, number> = {
        [AxisButtonKey.A]: 0xf25c54,
        [AxisButtonKey.X]: 0x3f79f3,
        [AxisButtonKey.I]: 0xf7b32b,
        [AxisButtonKey.S]: 0x2ec4b6,
        [AxisButtonKey.W]: 0xb15cf2,
    };
    private static readonly _DEFAULT_PARAMS: AxisInputParams = {
        moveSpeed: 2,
        jumpSpeed: 5,
    };

    private readonly _params: AxisInputParams = { ...AxisInputThreeBehavior._DEFAULT_PARAMS };
    private readonly _initialPosition: Vector3;
    private _verticalSpeed = 0;

    constructor(target: Mesh<BufferGeometry, MeshStandardMaterial>) {
        super(target);
        this._initialPosition = target.position.clone();
    }

    public override init(): void {
        this.reset();
        super.init();
        this._addCallbacks();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
        this._verticalSpeed = 0;
        this._target.position.copy(this._initialPosition);
        this._target.material.color.set(AxisInputThreeBehavior._DEFAULT_COLOR);
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        AxisManager.onButtonDown.add(this._onButtonDown);
        AxisManager.onButtonUp.add(this._onButtonUp);
    }

    private _removeCallbacks(): void {
        AxisManager.onButtonDown.remove(this._onButtonDown);
        AxisManager.onButtonUp.remove(this._onButtonUp);
    }

    private readonly _onButtonDown = (key: AxisButtonKey): void => {
        this._updateColor();
        if (key === AxisButtonKey.W && this._isOnGround()) this._verticalSpeed = this._params.jumpSpeed;
    };

    private readonly _onButtonUp = (): void => {
        this._updateColor();
    };

    private _move(dt: number): void {
        const forward = AxisManager.getJoystickPosition(AxisInputThreeBehavior._FORWARD_GAMEPAD_ID).y;
        const side = AxisManager.getJoystickPosition(AxisInputThreeBehavior._SIDE_GAMEPAD_ID).x;
        const distance = this._params.moveSpeed * dt;
        const limit = AxisInputThreeBehavior._MOVE_LIMIT;
        this._target.position.x = MathUtils.clamp(this._target.position.x + side * distance, -limit, limit);
        this._target.position.z = MathUtils.clamp(this._target.position.z - forward * distance, -limit, limit);
    }

    private _fall(dt: number): void {
        this._verticalSpeed -= AxisInputThreeBehavior._GRAVITY * dt;
        this._target.position.y += this._verticalSpeed * dt;
        if (!this._isOnGround()) return;
        this._target.position.y = this._initialPosition.y;
        this._verticalSpeed = 0;
    }

    private _isOnGround(): boolean {
        return this._target.position.y <= this._initialPosition.y;
    }

    private _updateColor(): void {
        this._target.material.color.set(this._getHeldButtonColor());
    }

    private _getHeldButtonColor(): number {
        for (const key of Object.values(AxisButtonKey)) {
            for (const gamepadId of Object.values(AxisGamepadId)) {
                if (AxisManager.isButtonDown(key, gamepadId)) return AxisInputThreeBehavior._BUTTON_COLORS[key];
            }
        }
        return AxisInputThreeBehavior._DEFAULT_COLOR;
    }

    public override update(dt: number): void {
        this._move(dt);
        this._fall(dt);
    }

    public override setupDebug(folder: FolderApi): void {
        const axisInputFolder = folder.addFolder({ title: 'Axis Input Behavior', expanded: false });
        axisInputFolder.addBinding(this, 'isEnabled');
        axisInputFolder.addBinding(this._params, 'moveSpeed', { min: 0, max: 10, step: 0.01 });
        axisInputFolder.addBinding(this._params, 'jumpSpeed', { min: 0, max: 15, step: 0.01 });
    }
}

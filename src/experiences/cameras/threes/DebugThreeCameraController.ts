import { CameraId } from '@/constants/CameraId';
import { ThreeCameraType } from '@/constants/ThreeCameraType';
import DomKeyboardManager from '@/managers/doms/DomKeyboardManager';
import DomPointerManager from '@/managers/doms/DomPointerManager';
import ThreeRaycasterManager from '@/managers/threes/ThreeRaycasterManager';
import { KeyboardCode } from '@benjos/spices';
import { Vector3, type Scene } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import ThreeCameraControllerBase, { type ThreeCameraOptions } from './bases/ThreeCameraControllerBase';

export default class DebugThreeCameraController extends ThreeCameraControllerBase<OrbitControls> {
    private static readonly _CAMERA_OPTIONS: ThreeCameraOptions = {
        type: ThreeCameraType.PERSPECTIVE,
        fov: 75,
        near: 0.1,
        far: 1000,
    };
    private static readonly _DEFAULT_CAMERA_POSITION: Vector3 = new Vector3(0, 1.5, 3);
    private static readonly _CONTROLS_DAMPING_FACTOR: number = 0.05;
    private static readonly _CONTROLS_CENTER_KEY: string = KeyboardCode.CONTROL_LEFT;

    private readonly _scene: Scene;
    private readonly _domElement: HTMLElement;

    constructor(scene: Scene, domElement: HTMLElement) {
        super(CameraId.THREE_DEBUG, DebugThreeCameraController._CAMERA_OPTIONS);
        this._scene = scene;
        this._domElement = domElement;
        this._camera.position.copy(DebugThreeCameraController._DEFAULT_CAMERA_POSITION);
        this._controls = this._generateControls(domElement);
        this.disable();
    }

    public override enable(): void {
        super.enable();
        this._addCallbacks();
    }

    public override disable(): void {
        super.disable();
        this._removeCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        DomPointerManager.onPointerDown.add(this._onPointerDown);
    }

    private _removeCallbacks(): void {
        DomPointerManager.onPointerDown.remove(this._onPointerDown);
    }

    private _generateControls(domElement: HTMLElement): OrbitControls {
        const controls = new OrbitControls(this._camera, domElement);
        controls.enableDamping = true;
        controls.dampingFactor = DebugThreeCameraController._CONTROLS_DAMPING_FACTOR;
        return controls;
    }

    private readonly _onPointerDown = (event: PointerEvent): void => {
        if (event.target !== this._domElement) return;
        if (DomKeyboardManager.isKeyDown(DebugThreeCameraController._CONTROLS_CENTER_KEY)) {
            this._setOrbitTargetToPointer();
        }
    };

    private _setOrbitTargetToPointer(): void {
        const [firstIntersect] = ThreeRaycasterManager.castFromCameraToPointer(
            this._camera,
            this._scene.children,
            this._domElement
        );
        if (!firstIntersect) return;
        this._controls?.target.copy(firstIntersect.point);
        this._controls?.update();
    }
}

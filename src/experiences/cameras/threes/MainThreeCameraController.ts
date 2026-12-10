import { CameraId } from '@/constants/CameraId';
import { ThreeCameraType } from '@/constants/ThreeCameraType';
import { Vector3 } from 'three';
import ThreeCameraControllerBase, { type ThreeCameraOptions } from './bases/ThreeCameraControllerBase';

export default class MainThreeCameraController extends ThreeCameraControllerBase {
    private static readonly _CAMERA_OPTIONS: ThreeCameraOptions = {
        type: ThreeCameraType.PERSPECTIVE,
        fov: 75,
        near: 0.1,
        far: 1000,
    };
    private static readonly _DEFAULT_CONTAINER_POSITION: Vector3 = new Vector3(0, 1.5, 3);

    constructor() {
        super(CameraId.THREE_MAIN, MainThreeCameraController._CAMERA_OPTIONS);
        this._container.position.copy(MainThreeCameraController._DEFAULT_CONTAINER_POSITION);
    }

    public override update(dt: number): void {
        super.update(dt);
    }
}

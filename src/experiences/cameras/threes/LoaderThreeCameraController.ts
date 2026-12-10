import { CameraId } from '@/constants/CameraId';
import { ThreeCameraType } from '@/constants/ThreeCameraType';
import { Vector3 } from 'three';
import ThreeCameraControllerBase, { type ThreeCameraOptions } from './bases/ThreeCameraControllerBase';

export default class LoaderThreeCameraController extends ThreeCameraControllerBase {
    private static readonly _CAMERA_OPTIONS: ThreeCameraOptions = {
        type: ThreeCameraType.PERSPECTIVE,
        fov: 75,
        near: 0.1,
        far: 1,
    };
    private static readonly _DEFAULT_CONTAINER_POSITION: Vector3 = new Vector3(0, 0, 0);

    constructor() {
        super(CameraId.THREE_LOADER, LoaderThreeCameraController._CAMERA_OPTIONS);
        this._container.position.copy(LoaderThreeCameraController._DEFAULT_CONTAINER_POSITION);
    }

    public override update(dt: number): void {
        super.update(dt);
    }
}

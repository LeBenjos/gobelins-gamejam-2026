import type { CameraId } from '@/constants/CameraId';
import { ThreeCameraType } from '@/constants/ThreeCameraType';
import { Object3D, OrthographicCamera, PerspectiveCamera } from 'three';

interface CameraOptionsBase {
    near?: number;
    far?: number;
}

interface PerspectiveCameraOptions extends CameraOptionsBase {
    type: typeof ThreeCameraType.PERSPECTIVE;
    fov?: number;
    aspect?: number;
}

interface OrthographicCameraOptions extends CameraOptionsBase {
    type: typeof ThreeCameraType.ORTHOGRAPHIC;
    left: number;
    right: number;
    top: number;
    bottom: number;
}

export type ThreeCameraOptions = PerspectiveCameraOptions | OrthographicCameraOptions;

export interface ThreeControls {
    enabled: boolean;
    update(delta?: number): void;
    dispose(): void;
}

export default abstract class ThreeCameraControllerBase<T extends ThreeControls = ThreeControls> extends Object3D {
    protected readonly _cameraId: CameraId;
    protected readonly _container: Object3D;
    protected readonly _camera: PerspectiveCamera | OrthographicCamera;
    protected _controls?: T;

    constructor(cameraId: CameraId, cameraOptions: ThreeCameraOptions) {
        super();
        this._cameraId = cameraId;

        this._container = this._generateContainer();
        this._camera = this._generateCamera(cameraOptions);
    }

    private _generateContainer(): Object3D {
        const container = new Object3D();
        this.add(container);
        return container;
    }

    private _generateCamera(cameraOptions: ThreeCameraOptions): PerspectiveCamera | OrthographicCamera {
        const camera =
            cameraOptions.type === ThreeCameraType.PERSPECTIVE
                ? new PerspectiveCamera(cameraOptions.fov, cameraOptions.aspect, cameraOptions.near, cameraOptions.far)
                : new OrthographicCamera(
                      cameraOptions.left,
                      cameraOptions.right,
                      cameraOptions.top,
                      cameraOptions.bottom,
                      cameraOptions.near,
                      cameraOptions.far
                  );
        this._container.add(camera);
        return camera;
    }

    public enable(): void {
        if (this._controls) this._controls.enabled = true;
    }

    public disable(): void {
        if (this._controls) this._controls.enabled = false;
    }

    public resize(aspect: number): void {
        if (this._camera instanceof PerspectiveCamera) {
            this._camera.aspect = aspect;
        } else if (this._camera instanceof OrthographicCamera) {
            const verticalSize = this._camera.top - this._camera.bottom;
            const horizontalCenter = (this._camera.left + this._camera.right) / 2;
            const halfWidth = (verticalSize * aspect) / 2;
            this._camera.left = horizontalCenter - halfWidth;
            this._camera.right = horizontalCenter + halfWidth;
        }
        this._camera.updateProjectionMatrix();
    }

    public update(_dt: number): void {
        if (this._controls) this._controls.update();
    }

    public get cameraId(): CameraId {
        return this._cameraId;
    }

    public get container(): Object3D {
        return this._container;
    }

    public get camera(): PerspectiveCamera | OrthographicCamera {
        return this._camera;
    }
}

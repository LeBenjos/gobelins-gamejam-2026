import type { Camera, Vector3 } from 'three';

class ThreeCameraManager {
    private _camera: Camera | null = null;

    public setCamera(camera: Camera): void {
        this._camera = camera;
    }

    public project(position: Vector3): Vector3 {
        if (!this._camera) throw new Error('[ThreeCameraManager]: no camera set by the main three app yet');
        return position.project(this._camera);
    }
}

export default new ThreeCameraManager();

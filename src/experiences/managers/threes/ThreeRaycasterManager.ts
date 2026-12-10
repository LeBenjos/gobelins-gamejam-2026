import DomPointerManager from '@/managers/doms/DomPointerManager';
import { Raycaster, Vector2, type Camera, type Intersection, type Object3D } from 'three';

class ThreeRaycasterManager {
    private readonly _raycaster = new Raycaster();
    private readonly _pointerPosition = new Vector2();

    public init(): void {
        //
    }

    public castFromCameraToPointer(
        camera: Camera,
        objects: Object3D[],
        element: HTMLElement,
        recursive = true
    ): Intersection[] {
        const rect = element.getBoundingClientRect();
        this._pointerPosition.set(
            ((DomPointerManager.x - rect.left) / rect.width) * 2 - 1,
            -((DomPointerManager.y - rect.top) / rect.height) * 2 + 1
        );
        this._raycaster.setFromCamera(this._pointerPosition, camera);
        const intersects = this._raycaster.intersectObjects(objects, recursive);
        return intersects;
    }
}

export default new ThreeRaycasterManager();

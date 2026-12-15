import DomResizeManager from '@/managers/doms/DomResizeManager';
import { Vector2, type Camera, type Scene } from 'three';
import { WebGPURenderer, type WebGPURendererParameters } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export default abstract class ThreeWebGPURendererBase extends WebGPURenderer {
    protected readonly _maxPixelRatio: number = 2;
    protected _renderScale = 1;
    private readonly _scene: Scene;
    private _camera: Camera;
    private readonly _size = new Vector2();

    constructor(scene: Scene, camera: Camera, parameters: WebGPURendererParameters = {}) {
        super(parameters);

        this._scene = scene;
        this._camera = camera;
    }

    public setCamera(camera: Camera): void {
        this._camera = camera;
    }

    public resize(width: number, height: number): void {
        const pixelRatio = Math.min(DomResizeManager.pixelRatio, this._maxPixelRatio) * this._renderScale;
        this.getSize(this._size);
        if (this._size.x === width && this._size.y === height && this.getPixelRatio() === pixelRatio) return;
        this.setSize(width, height, false);
        if (this.getPixelRatio() !== pixelRatio) this.setPixelRatio(pixelRatio);
    }

    public update(_dt: number): void {
        this.render(this._scene, this._camera);
    }

    public setupDebug(_folder: FolderApi): void {
        //
    }
}

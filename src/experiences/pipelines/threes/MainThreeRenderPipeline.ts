import CameraFilmThreeShader from '@/shaders/threes/CameraFilmThreeShader';
import type { Camera, Scene } from 'three';
import type { Node, PassNode, WebGPURenderer } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';
import ThreeRenderPipelineBase from './bases/ThreeRenderPipelineBase';

export default class MainThreeRenderPipeline extends ThreeRenderPipelineBase {
    declare private _cameraFilm: CameraFilmThreeShader;

    constructor(renderer: WebGPURenderer, scene: Scene, camera: Camera) {
        super(renderer, scene, camera);
        this.outputColorTransform = false;
    }

    protected override _generateOutputNode(scenePass: PassNode): Node {
        this._cameraFilm = new CameraFilmThreeShader();
        return this._cameraFilm.getOutputNode(scenePass);
    }

    public override update(dt: number): void {
        this._cameraFilm.update(dt);
        super.update(dt);
    }

    public override setupDebug(folder: FolderApi): void {
        this._cameraFilm.setupDebug(folder);
    }
}

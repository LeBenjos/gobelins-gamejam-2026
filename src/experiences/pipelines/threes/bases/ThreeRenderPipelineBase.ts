import type { Camera, RenderTargetOptions, Scene } from 'three';
import { pass } from 'three/tsl';
import { RenderPipeline, type Node, type PassNode, type WebGPURenderer } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export default abstract class ThreeRenderPipelineBase extends RenderPipeline {
    private static readonly _SCENE_PASS_OPTIONS: RenderTargetOptions = { stencilBuffer: true };

    private readonly _scenePass: PassNode;

    constructor(renderer: WebGPURenderer, scene: Scene, camera: Camera) {
        super(renderer);
        this._scenePass = this._generateScenePass(scene, camera);
        this.outputNode = this._generateOutputNode(this._scenePass);
    }

    private _generateScenePass(scene: Scene, camera: Camera): PassNode {
        return pass(scene, camera, ThreeRenderPipelineBase._SCENE_PASS_OPTIONS);
    }

    protected abstract _generateOutputNode(scenePass: PassNode): Node;

    public setCamera(camera: Camera): void {
        this._scenePass.camera = camera;
    }

    public update(_dt: number): void {
        this.render();
    }

    public setupDebug(_folder: FolderApi): void {
        //
    }
}

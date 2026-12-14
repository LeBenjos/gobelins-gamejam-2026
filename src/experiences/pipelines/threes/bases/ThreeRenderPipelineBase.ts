import type { Camera, Scene } from 'three';
import { pass } from 'three/tsl';
import { RenderPipeline, type Node, type PassNode, type WebGPURenderer } from 'three/webgpu';

export default abstract class ThreeRenderPipelineBase extends RenderPipeline {
    private readonly _scenePass: PassNode;

    constructor(renderer: WebGPURenderer, scene: Scene, camera: Camera) {
        super(renderer);
        this._scenePass = this._generateScenePass(scene, camera);
        this.outputNode = this._generateOutputNode(this._scenePass);
    }

    private _generateScenePass(scene: Scene, camera: Camera): PassNode {
        return pass(scene, camera);
    }

    protected abstract _generateOutputNode(scenePass: PassNode): Node;

    public setCamera(camera: Camera): void {
        this._scenePass.camera = camera;
    }

    public update(_dt: number): void {
        this.render();
    }
}

import type { Camera, Scene } from 'three';
import { smaa } from 'three/addons/tsl/display/SMAANode.js';
import { renderOutput } from 'three/tsl';
import type { Node, PassNode, WebGPURenderer } from 'three/webgpu';
import ThreeRenderPipelineBase from './bases/ThreeRenderPipelineBase';

export default class MainThreeRenderPipeline extends ThreeRenderPipelineBase {
    constructor(renderer: WebGPURenderer, scene: Scene, camera: Camera) {
        super(renderer, scene, camera);
        this.outputColorTransform = false;
    }

    protected override _generateOutputNode(scenePass: PassNode): Node {
        return smaa(renderOutput(scenePass));
    }
}

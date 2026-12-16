import { ThreeLayerId } from '@/constants/ThreeLayerId';
import CameraFilmThreeShader from '@/shaders/threes/CameraFilmThreeShader';
import SceneDepthThreeShader from '@/shaders/threes/SceneDepthThreeShader';
import { Layers, type Camera, type Scene } from 'three';
import { pass, vec4 } from 'three/tsl';
import type { Node, PassNode, WebGPURenderer } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';
import ThreeRenderPipelineBase from './bases/ThreeRenderPipelineBase';

interface MainThreeRenderPipelineParams {
    softResolutionScale: number;
}

export default class MainThreeRenderPipeline extends ThreeRenderPipelineBase {
    private static readonly _SOFT_SAMPLES: number = 0;
    private static readonly _DEFAULT_PARAMS: MainThreeRenderPipelineParams = {
        softResolutionScale: 0.5,
    };

    private readonly _params: MainThreeRenderPipelineParams = { ...MainThreeRenderPipeline._DEFAULT_PARAMS };
    declare private _softPass: PassNode;
    declare private _cameraFilm: CameraFilmThreeShader;

    constructor(renderer: WebGPURenderer, scene: Scene, camera: Camera) {
        super(renderer, scene, camera);
        this.outputColorTransform = false;
        this._applyParams();
    }

    protected override _generateOutputNode(scenePass: PassNode): Node {
        SceneDepthThreeShader.setDepthTexture(scenePass.getTexture('depth'));
        this._softPass = this._generateSoftPass(scenePass);
        this._cameraFilm = new CameraFilmThreeShader();
        return this._cameraFilm.getOutputNode(this._generateSceneColorNode(scenePass));
    }

    private _generateSoftPass(scenePass: PassNode): PassNode {
        const softPass = pass(scenePass.scene, scenePass.camera, {
            samples: MainThreeRenderPipeline._SOFT_SAMPLES,
            autoClearColor: false,
        });
        const layers = new Layers();
        layers.set(ThreeLayerId.SOFT);
        softPass.setLayers(layers);
        return softPass;
    }

    private _generateSceneColorNode(scenePass: PassNode): Node<'vec4'> {
        const scene = scenePass.getTextureNode();
        const soft = this._softPass.getTextureNode();
        return vec4(scene.rgb.mul(soft.a.oneMinus()).add(soft.rgb), scene.a);
    }

    private _applyParams(): void {
        this._softPass.setResolutionScale(this._params.softResolutionScale);
    }

    private _clearSoftPassToTransparent(): void {
        const renderTarget = this.renderer.getRenderTarget();
        this.renderer.setRenderTarget(this._softPass.renderTarget);
        this.renderer.clearColor();
        this.renderer.setRenderTarget(renderTarget);
    }

    public override setCamera(camera: Camera): void {
        super.setCamera(camera);
        this._softPass.camera = camera;
    }

    public override update(dt: number): void {
        this._cameraFilm.update(dt);
        this._clearSoftPassToTransparent();
        super.update(dt);
    }

    public override setupDebug(folder: FolderApi): void {
        this._cameraFilm.setupDebug(folder);
        const softFolder = folder.addFolder({ title: 'Soft Pass', expanded: false });
        softFolder.addBinding(this._params, 'softResolutionScale', { min: 0.25, max: 1, step: 0.05 });
        softFolder.on('change', () => this._applyParams());
    }
}

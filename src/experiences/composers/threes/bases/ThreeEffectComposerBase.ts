import {
    HalfFloatType,
    Vector2,
    WebGLRenderTarget,
    type Camera,
    type Scene,
    type TextureDataType,
    type WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { Pass } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import ThreePassBase from './passes/ThreePassBase';

export interface ThreeEffectComposerOptions {
    samples?: number;
    type?: TextureDataType;
}

export default abstract class ThreeEffectComposerBase extends EffectComposer {
    protected static readonly _DEFAULT_RENDER_TARGET_SAMPLES: number = 4;
    protected static readonly _DEFAULT_RENDER_TARGET_TYPE: TextureDataType = HalfFloatType;

    private readonly _renderPass: RenderPass;
    private readonly _outputPass: OutputPass;
    private readonly _size = new Vector2();

    constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera, options: ThreeEffectComposerOptions = {}) {
        const samples = options.samples ?? ThreeEffectComposerBase._DEFAULT_RENDER_TARGET_SAMPLES;
        const type = options.type ?? ThreeEffectComposerBase._DEFAULT_RENDER_TARGET_TYPE;
        const rendererSize = renderer.getSize(new Vector2());
        super(renderer, new WebGLRenderTarget(rendererSize.x, rendererSize.y, { samples, type }));

        this._renderPass = this._generateRenderPass(scene, camera);
        this._outputPass = this._generateOutputPass();
        this.resize();
    }

    public setCamera(camera: Camera): void {
        this._renderPass.camera = camera;
    }

    public resize(): void {
        this.renderer.getSize(this._size);
        this.setPixelRatio(this.renderer.getPixelRatio());
        this.setSize(this._size.x, this._size.y);
    }

    private _generateRenderPass(scene: Scene, camera: Camera): RenderPass {
        const renderPass = new RenderPass(scene, camera);
        this.addPass(renderPass);
        return renderPass;
    }

    private _generateOutputPass(): OutputPass {
        const outputPass = new OutputPass();
        this.addPass(outputPass);
        return outputPass;
    }

    protected _addPass(pass: Pass): void {
        this.insertPass(pass, this.passes.indexOf(this._outputPass));
    }

    public update(dt: number): void {
        for (const pass of this.passes) {
            if (pass instanceof ThreePassBase) pass.update(dt);
        }
        this.render(dt);
    }
}

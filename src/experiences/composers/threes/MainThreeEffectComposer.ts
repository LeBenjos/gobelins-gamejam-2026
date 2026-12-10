import type { Camera, Scene, WebGLRenderer } from 'three';
import { GlitchPass } from 'three/addons/postprocessing/GlitchPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import ThreeEffectComposerBase from './bases/ThreeEffectComposerBase';
import TemplateThreePass from './passes/templates/TemplateThreePass';

export default class MainThreeEffectComposer extends ThreeEffectComposerBase {
    constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
        super(renderer, scene, camera);
        this._addPass(new TemplateThreePass());
        this._addPass(new GlitchPass());
        this._addPass(new SMAAPass());
    }

    public override update(dt: number): void {
        super.update(dt);
    }
}

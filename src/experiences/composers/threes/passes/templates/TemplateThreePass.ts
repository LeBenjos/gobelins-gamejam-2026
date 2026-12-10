import ThreePassBase from '@/composers/threes/bases/passes/ThreePassBase';
import { Uniform, type IUniform, type Texture } from 'three';
import TemplatePassFragmentShader from './TemplatePassFragmentShader.glsl';
import TemplatePassVertexShader from './TemplatePassVertexShader.glsl';

interface TemplateThreePassUniforms {
    [name: string]: IUniform;
    tDiffuse: IUniform<Texture | null>;
    uTime: IUniform<number>;
}

export default class TemplateThreePass extends ThreePassBase {
    declare public uniforms: TemplateThreePassUniforms;

    constructor() {
        super({
            uniforms: {
                tDiffuse: new Uniform(null),
                uTime: new Uniform(0),
            },
            vertexShader: TemplatePassVertexShader,
            fragmentShader: TemplatePassFragmentShader,
        });
    }

    public override update(dt: number): void {
        super.update(dt);
        this.uniforms.uTime.value += dt;
    }
}

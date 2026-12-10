import type { IUniform } from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export interface PassShader {
    uniforms?: Record<string, IUniform>;
    vertexShader: string;
    fragmentShader: string;
    defines?: Record<string, unknown>;
}

export default abstract class ThreePassBase extends ShaderPass {
    constructor(shader: PassShader) {
        super(shader);
    }

    public update(_dt: number): void {
        //
    }
}

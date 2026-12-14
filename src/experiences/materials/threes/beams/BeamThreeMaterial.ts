import { Color, DoubleSide, ShaderMaterial, Uniform, type IUniform } from 'three';
import BeamFragmentShader from './BeamFragmentShader.glsl';
import BeamVertexShader from './BeamVertexShader.glsl';

interface BeamThreeMaterialUniforms {
    [name: string]: IUniform;
    uColor: Uniform<Color>;
    uIntensity: Uniform<number>;
    uLengthFalloff: Uniform<number>;
    uEdgeFalloff: Uniform<number>;
}

export default class BeamThreeMaterial extends ShaderMaterial {
    private static readonly _DEFAULT_INTENSITY: number = 0.6;
    private static readonly _DEFAULT_LENGTH_FALLOFF: number = 0.6;
    private static readonly _DEFAULT_EDGE_FALLOFF: number = 1.5;

    declare public uniforms: BeamThreeMaterialUniforms;

    constructor(color: number) {
        super({
            transparent: true,
            depthWrite: false,
            side: DoubleSide,
            uniforms: {
                uColor: new Uniform(new Color(color)),
                uIntensity: new Uniform(BeamThreeMaterial._DEFAULT_INTENSITY),
                uLengthFalloff: new Uniform(BeamThreeMaterial._DEFAULT_LENGTH_FALLOFF),
                uEdgeFalloff: new Uniform(BeamThreeMaterial._DEFAULT_EDGE_FALLOFF),
            },
            vertexShader: BeamVertexShader,
            fragmentShader: BeamFragmentShader,
        });
    }
}

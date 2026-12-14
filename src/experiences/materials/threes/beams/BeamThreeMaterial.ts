import {
    AdditiveBlending,
    Color,
    ConeGeometry,
    DoubleSide,
    ShaderMaterial,
    Uniform,
    UniformsLib,
    UniformsUtils,
    type IUniform,
} from 'three';
import BeamFragmentShader from './BeamFragmentShader.glsl';
import BeamVertexShader from './BeamVertexShader.glsl';

interface BeamThreeMaterialUniforms {
    [name: string]: IUniform;
    uColor: Uniform<Color>;
    uIntensity: Uniform<number>;
    uLengthFalloff: Uniform<number>;
    uEdgeFalloff: Uniform<number>;
}

export interface BeamThreeMaterialParameters {
    color: number;
    intensity: number;
    lengthFalloff: number;
    edgeFalloff: number;
    fog: boolean;
}

export default class BeamThreeMaterial extends ShaderMaterial {
    declare public uniforms: BeamThreeMaterialUniforms;

    public static CreateGeometry(radialSegments: number): ConeGeometry {
        const geometry = new ConeGeometry(1, 1, radialSegments, 1, true);
        geometry.translate(0, -0.5, 0);
        geometry.rotateX(-Math.PI / 2);
        return geometry;
    }

    constructor(parameters: BeamThreeMaterialParameters) {
        super({
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            side: DoubleSide,
            fog: parameters.fog,
            uniforms: {
                ...UniformsUtils.clone(UniformsLib.fog),
                uColor: new Uniform(new Color(parameters.color)),
                uIntensity: new Uniform(parameters.intensity),
                uLengthFalloff: new Uniform(parameters.lengthFalloff),
                uEdgeFalloff: new Uniform(parameters.edgeFalloff),
            },
            vertexShader: BeamVertexShader,
            fragmentShader: BeamFragmentShader,
        });
    }
}

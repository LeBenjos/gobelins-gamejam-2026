import type Waves from '@/tools/Waves';
import {
    MeshStandardMaterial,
    type MeshStandardMaterialParameters,
    type WebGLProgramParametersWithUniforms,
} from 'three';
import WaterWavesBeginVertex from './WaterWavesBeginVertex.glsl';
import WaterWavesNormalVertex from './WaterWavesNormalVertex.glsl';
import WaterWavesParsVertex from './WaterWavesParsVertex.glsl';

export default class WaterThreeMaterial extends MeshStandardMaterial {
    private static readonly _COMMON_CHUNK: string = '#include <common>';
    private static readonly _BEGIN_NORMAL_CHUNK: string = '#include <beginnormal_vertex>';
    private static readonly _BEGIN_CHUNK: string = '#include <begin_vertex>';
    private static readonly _DEFAULT_PARAMETERS: MeshStandardMaterialParameters = {
        color: 0x0a1420,
        roughness: 0.25,
        metalness: 0,
    };

    private readonly _waves: Waves;

    constructor(waves: Waves) {
        super(WaterThreeMaterial._DEFAULT_PARAMETERS);
        this._waves = waves;
        this.defines = { WAVE_COUNT: waves.count };
        this.onBeforeCompile = this._injectWaves;
    }

    private readonly _injectWaves = (shader: WebGLProgramParametersWithUniforms): void => {
        Object.assign(shader.uniforms, this._waves.uniforms);
        shader.vertexShader = shader.vertexShader
            .replace(WaterThreeMaterial._COMMON_CHUNK, `${WaterThreeMaterial._COMMON_CHUNK}\n${WaterWavesParsVertex}`)
            .replace(
                WaterThreeMaterial._BEGIN_NORMAL_CHUNK,
                `${WaterThreeMaterial._BEGIN_NORMAL_CHUNK}\n${WaterWavesNormalVertex}`
            )
            .replace(WaterThreeMaterial._BEGIN_CHUNK, `${WaterThreeMaterial._BEGIN_CHUNK}\n${WaterWavesBeginVertex}`);
    };
}

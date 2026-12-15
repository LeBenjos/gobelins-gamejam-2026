import { NoToneMapping, SRGBColorSpace, type Camera, type ColorSpace, type Scene, type ToneMapping } from 'three';
import type { WebGPURendererParameters } from 'three/webgpu';
import ThreeWebGPURendererBase from './bases/ThreeWebGPURendererBase';

export default class LoaderThreeWebGPURenderer extends ThreeWebGPURendererBase {
    private static readonly _DEFAULT_TONE_MAPPING: ToneMapping = NoToneMapping;
    private static readonly _DEFAULT_OUTPUT_COLOR_SPACE: ColorSpace = SRGBColorSpace;
    private static readonly _DEFAULT_TONE_MAPPING_EXPOSURE: number = 1;
    private static readonly _DEFAULT_CLEAR_ALPHA: number = 0;

    protected override readonly _maxPixelRatio: number = 1;

    constructor(scene: Scene, camera: Camera, parameters: WebGPURendererParameters = {}) {
        super(scene, camera, parameters);
        this.toneMapping = LoaderThreeWebGPURenderer._DEFAULT_TONE_MAPPING;
        this.toneMappingExposure = LoaderThreeWebGPURenderer._DEFAULT_TONE_MAPPING_EXPOSURE;
        this.outputColorSpace = LoaderThreeWebGPURenderer._DEFAULT_OUTPUT_COLOR_SPACE;
        this.setClearAlpha(LoaderThreeWebGPURenderer._DEFAULT_CLEAR_ALPHA);
    }
}

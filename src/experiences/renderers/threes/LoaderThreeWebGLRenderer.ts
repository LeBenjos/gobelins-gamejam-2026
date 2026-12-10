import {
    NoToneMapping,
    SRGBColorSpace,
    type Camera,
    type ColorSpace,
    type Scene,
    type ToneMapping,
    type WebGLRendererParameters,
} from 'three';
import ThreeWebGLRendererBase from './bases/ThreeWebGLRendererBase';

export default class LoaderThreeWebGLRenderer extends ThreeWebGLRendererBase {
    private static readonly _DEFAULT_TONE_MAPPING: ToneMapping = NoToneMapping;
    private static readonly _DEFAULT_OUTPUT_COLOR_SPACE: ColorSpace = SRGBColorSpace;
    private static readonly _DEFAULT_TONE_MAPPING_EXPOSURE: number = 1;
    private static readonly _DEFAULT_CLEAR_ALPHA: number = 0;

    protected override readonly _maxPixelRatio: number = 1;

    constructor(scene: Scene, camera: Camera, parameters: WebGLRendererParameters = {}) {
        super(scene, camera, parameters);
        this.toneMapping = LoaderThreeWebGLRenderer._DEFAULT_TONE_MAPPING;
        this.toneMappingExposure = LoaderThreeWebGLRenderer._DEFAULT_TONE_MAPPING_EXPOSURE;
        this.outputColorSpace = LoaderThreeWebGLRenderer._DEFAULT_OUTPUT_COLOR_SPACE;
        this.setClearAlpha(LoaderThreeWebGLRenderer._DEFAULT_CLEAR_ALPHA);
    }
}

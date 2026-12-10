import {
    ACESFilmicToneMapping,
    AgXToneMapping,
    CineonToneMapping,
    LinearSRGBColorSpace,
    LinearToneMapping,
    NeutralToneMapping,
    NoToneMapping,
    PCFShadowMap,
    ReinhardToneMapping,
    SRGBColorSpace,
    type Camera,
    type ColorSpace,
    type Scene,
    type ShadowMapType,
    type ToneMapping,
    type WebGLRendererParameters,
} from 'three';
import type { FolderApi } from 'tweakpane';
import ThreeWebGLRendererBase from './bases/ThreeWebGLRendererBase';

export default class MainThreeWebGLRenderer extends ThreeWebGLRendererBase {
    private static readonly _DEFAULT_TONE_MAPPING: ToneMapping = AgXToneMapping;
    private static readonly _DEFAULT_OUTPUT_COLOR_SPACE: ColorSpace = SRGBColorSpace;
    private static readonly _DEFAULT_SHADOW_MAP_TYPE: ShadowMapType = PCFShadowMap;
    private static readonly _DEFAULT_TONE_MAPPING_EXPOSURE: number = 1;
    private static readonly _DEFAULT_CLEAR_ALPHA: number = 0;

    constructor(scene: Scene, camera: Camera, parameters: WebGLRendererParameters = {}) {
        super(scene, camera, parameters);
        this.toneMapping = MainThreeWebGLRenderer._DEFAULT_TONE_MAPPING;
        this.toneMappingExposure = MainThreeWebGLRenderer._DEFAULT_TONE_MAPPING_EXPOSURE;
        this.outputColorSpace = MainThreeWebGLRenderer._DEFAULT_OUTPUT_COLOR_SPACE;
        this.shadowMap.enabled = true;
        this.shadowMap.type = MainThreeWebGLRenderer._DEFAULT_SHADOW_MAP_TYPE;
        this.setClearAlpha(MainThreeWebGLRenderer._DEFAULT_CLEAR_ALPHA);
    }

    public override setupDebug(folder: FolderApi): void {
        const rendererFolder = folder.addFolder({ title: 'Renderer', expanded: false });
        rendererFolder.addBinding(this, 'toneMapping', {
            options: {
                NoToneMapping,
                LinearToneMapping,
                ReinhardToneMapping,
                CineonToneMapping,
                ACESFilmicToneMapping,
                AgXToneMapping,
                NeutralToneMapping,
            },
        });
        rendererFolder.addBinding(this, 'toneMappingExposure', { min: 0, max: 10, step: 0.001 });
        rendererFolder.addBinding(this, 'outputColorSpace', { options: { SRGBColorSpace, LinearSRGBColorSpace } });
    }
}

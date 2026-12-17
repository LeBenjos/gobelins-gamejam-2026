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
    Vector2,
    type Camera,
    type ColorSpace,
    type Scene,
    type ShadowMapType,
    type ToneMapping,
} from 'three';
import type { WebGPURendererParameters } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';
import ThreeWebGPURendererBase from './bases/ThreeWebGPURendererBase';

interface MainRendererParams {
    renderScale: number;
}

export default class MainThreeWebGPURenderer extends ThreeWebGPURendererBase {
    private static readonly _DEFAULT_TONE_MAPPING: ToneMapping = AgXToneMapping;
    private static readonly _DEFAULT_OUTPUT_COLOR_SPACE: ColorSpace = LinearSRGBColorSpace;
    private static readonly _DEFAULT_SHADOW_MAP_TYPE: ShadowMapType = PCFShadowMap;
    private static readonly _DEFAULT_TONE_MAPPING_EXPOSURE: number = 5;
    private static readonly _DEFAULT_CLEAR_ALPHA: number = 0;
    private static readonly _DEFAULT_PARAMS: MainRendererParams = {
        renderScale: 0.75,
    };

    private readonly _params: MainRendererParams = { ...MainThreeWebGPURenderer._DEFAULT_PARAMS };
    private readonly _cssSize = new Vector2();

    constructor(scene: Scene, camera: Camera, parameters: WebGPURendererParameters = {}) {
        super(scene, camera, parameters);
        this.toneMapping = MainThreeWebGPURenderer._DEFAULT_TONE_MAPPING;
        this.toneMappingExposure = MainThreeWebGPURenderer._DEFAULT_TONE_MAPPING_EXPOSURE;
        this.outputColorSpace = MainThreeWebGPURenderer._DEFAULT_OUTPUT_COLOR_SPACE;
        this.shadowMap.enabled = true;
        this.shadowMap.type = MainThreeWebGPURenderer._DEFAULT_SHADOW_MAP_TYPE;
        this.setClearAlpha(MainThreeWebGPURenderer._DEFAULT_CLEAR_ALPHA);
        this._renderScale = this._params.renderScale;
    }

    private _applyRenderScale(): void {
        this._renderScale = this._params.renderScale;
        this.getSize(this._cssSize);
        this.resize(this._cssSize.x, this._cssSize.y);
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
        rendererFolder
            .addBinding(this._params, 'renderScale', { min: 0.25, max: 1, step: 0.05 })
            .on('change', () => this._applyRenderScale());
    }
}

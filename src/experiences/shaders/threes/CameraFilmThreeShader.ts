import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import LampModel from '@/models/LampModel';
import { MathUtils } from 'three';
import { float, luminance, max, mix, rand, renderOutput, smoothstep, time, uniform, uv, vec3, vec4 } from 'three/tsl';
import type { Node, UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface CameraFilmParams {
    litExposure: number;
    darkExposure: number;
    brightenResponse: number;
    darkenResponse: number;
    redThreshold: number;
    redSoftness: number;
    vignetteStrength: number;
    vignetteRadius: number;
    vignetteSoftness: number;
    grainAmount: number;
    grainShadowBoost: number;
    grainRate: number;
}

export default class CameraFilmThreeShader {
    private static readonly _SCREEN_CENTER: number = 0.5;
    private static readonly _DEFAULT_PARAMS: CameraFilmParams = {
        litExposure: 1.6,
        darkExposure: 1.6,
        brightenResponse: 0.6,
        darkenResponse: 4,
        redThreshold: 0.04,
        redSoftness: 0.1,
        vignetteStrength: 0.7,
        vignetteRadius: 0.3,
        vignetteSoftness: 0.45,
        grainAmount: 0.055,
        grainShadowBoost: 0.8,
        grainRate: 24,
    };

    private readonly _params: CameraFilmParams = { ...CameraFilmThreeShader._DEFAULT_PARAMS };
    private readonly _exposure: UniformNode<'float', number> = uniform(1);
    private readonly _redThreshold: UniformNode<'float', number> = uniform(0);
    private readonly _redSoftness: UniformNode<'float', number> = uniform(1);
    private readonly _vignetteStrength: UniformNode<'float', number> = uniform(0);
    private readonly _vignetteRadius: UniformNode<'float', number> = uniform(0);
    private readonly _vignetteSoftness: UniformNode<'float', number> = uniform(1);
    private readonly _grainAmount: UniformNode<'float', number> = uniform(0);
    private readonly _grainShadowBoost: UniformNode<'float', number> = uniform(0);
    private readonly _grainRate: UniformNode<'float', number> = uniform(1);

    constructor() {
        this._applyParams();
    }

    private _applyParams(): void {
        const params = this._params;
        this._redThreshold.value = params.redThreshold;
        this._redSoftness.value = params.redSoftness;
        this._vignetteStrength.value = params.vignetteStrength;
        this._vignetteRadius.value = params.vignetteRadius;
        this._vignetteSoftness.value = params.vignetteSoftness;
        this._grainAmount.value = params.grainAmount;
        this._grainShadowBoost.value = params.grainShadowBoost;
        this._grainRate.value = params.grainRate;
    }

    public getOutputNode(sceneColor: Node<'vec4'>): Node {
        const screenUv = uv();
        const fromCenter = screenUv.sub(CameraFilmThreeShader._SCREEN_CENTER);
        const display = renderOutput(vec4(sceneColor.rgb.mul(this._exposure), sceneColor.a));
        const color = display.rgb;
        const grey = luminance(color);
        const redness = smoothstep(
            this._redThreshold,
            this._redThreshold.add(this._redSoftness),
            color.r.sub(max(color.g, color.b))
        );
        const graded = mix(vec3(grey), color, redness);
        const edge = smoothstep(
            this._vignetteRadius,
            this._vignetteRadius.add(this._vignetteSoftness),
            fromCenter.length()
        );
        const vignette = float(1).sub(this._vignetteStrength.mul(edge));
        const grainTime = time.mul(this._grainRate).floor().div(this._grainRate).fract();
        const grain = rand(screenUv.add(grainTime))
            .sub(CameraFilmThreeShader._SCREEN_CENTER)
            .mul(this._grainAmount)
            .mul(float(1).add(this._grainShadowBoost.mul(float(1).sub(grey))));
        return vec4(graded.mul(vignette).add(grain), display.a);
    }

    public update(dt: number): void {
        const { litExposure, darkExposure, brightenResponse, darkenResponse } = this._params;
        const target = MathUtils.lerp(darkExposure, litExposure, LampModel.power);
        const current = this._exposure.value;
        const response = target > current ? brightenResponse : darkenResponse;
        this._exposure.value = MathUtils.damp(current, target, response, dt);
    }

    private readonly _onParamChange = (): void => {
        this._applyParams();
    };

    public setupDebug(folder: FolderApi): void {
        folder.addBinding(this._exposure, 'value', { label: 'filmExposure', readonly: true });
        const filmFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Film');
        filmFolder
            .addBinding(this._params, 'litExposure', { min: 0, max: 5, step: 0.05 })
            .on('change', this._onParamChange);
        filmFolder
            .addBinding(this._params, 'darkExposure', { min: 0, max: 10, step: 0.05 })
            .on('change', this._onParamChange);
        filmFolder
            .addBinding(this._params, 'vignetteStrength', { min: 0, max: 1, step: 0.01 })
            .on('change', this._onParamChange);
        filmFolder
            .addBinding(this._params, 'grainAmount', { min: 0, max: 0.3, step: 0.005 })
            .on('change', this._onParamChange);
        const detailsFolder = filmFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'brightenResponse', { min: 0.05, max: 10, step: 0.05 });
        detailsFolder.addBinding(this._params, 'darkenResponse', { min: 0.05, max: 20, step: 0.05 });
        detailsFolder.addBinding(this._params, 'redThreshold', { min: 0, max: 0.5, step: 0.01 });
        detailsFolder.addBinding(this._params, 'redSoftness', { min: 0.01, max: 0.5, step: 0.01 });
        detailsFolder.addBinding(this._params, 'vignetteRadius', { min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._params, 'vignetteSoftness', { min: 0.01, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._params, 'grainShadowBoost', { min: 0, max: 4, step: 0.05 });
        detailsFolder.addBinding(this._params, 'grainRate', { min: 1, max: 60, step: 1 });
        detailsFolder.on('change', this._onParamChange);
    }
}

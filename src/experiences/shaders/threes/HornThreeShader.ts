import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import HornModel from '@/models/HornModel';
import { Color, MathUtils, Vector2 } from 'three';
import { float, renderGroup, smoothstep, step, uniform } from 'three/tsl';
import type { Node, UniformNode } from 'three/webgpu';

interface HornRevealParams {
    frontWidth: number;
    frontStrength: number;
    edgeFade: number;
    waveWidth: number;
    waveTrail: number;
    waveTrailStrength: number;
    waveIntensity: number;
}

export default class HornThreeShader {
    private static readonly _WAVE_COLOR: number = 0xd8e4ff;
    private static readonly _DEFAULT_PARAMS: HornRevealParams = {
        frontWidth: 6,
        frontStrength: 1.5,
        edgeFade: 0.2,
        waveWidth: 0.5,
        waveTrail: 4,
        waveTrailStrength: 0.25,
        waveIntensity: 0.5,
    };

    private readonly _params: HornRevealParams = { ...HornThreeShader._DEFAULT_PARAMS };
    private readonly _origin: UniformNode<'vec2', Vector2> = uniform(new Vector2()).setGroup(renderGroup);
    private readonly _waveRadius: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _range: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _reveal: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _frontWidth: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _frontStrength: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _edgeFade: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _waveColor: UniformNode<'color', Color> = uniform(new Color(HornThreeShader._WAVE_COLOR)).setGroup(
        renderGroup
    );
    private readonly _waveFade: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _waveWidth: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _waveTrail: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _waveTrailStrength: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _waveIntensity: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);

    constructor() {
        this._applyParams();
    }

    private _applyParams(): void {
        this._frontWidth.value = this._params.frontWidth;
        this._frontStrength.value = this._params.frontStrength;
        this._edgeFade.value = this._params.edgeFade;
        this._waveWidth.value = this._params.waveWidth;
        this._waveTrail.value = this._params.waveTrail;
        this._waveTrailStrength.value = this._params.waveTrailStrength;
        this._waveIntensity.value = this._params.waveIntensity;
    }

    private _getWaveFade(): number {
        if (!HornModel.isSounding) return 0;
        const progress = HornModel.waveRadius / HornModel.range;
        return 1 - MathUtils.smoothstep(progress, 1 - this._params.edgeFade, 1);
    }

    public getRevealNode(position: Node<'vec3'>): Node<'float'> {
        const distance = position.xz.sub(this._origin).length();
        const inRange = float(1).sub(smoothstep(this._range.mul(float(1).sub(this._edgeFade)), this._range, distance));
        const passed = step(distance, this._waveRadius);
        const front = float(1).sub(smoothstep(0, this._frontWidth, distance.sub(this._waveRadius).abs()));
        return passed.add(front.mul(this._frontStrength)).mul(this._reveal).mul(inRange);
    }

    public getWaveLightNode(position: Node<'vec3'>): Node<'vec3'> {
        const behind = this._waveRadius.sub(position.xz.sub(this._origin).length());
        const front = float(1).sub(smoothstep(0, this._waveWidth, behind.abs()));
        const trail = float(1)
            .sub(smoothstep(0, this._waveTrail, behind))
            .mul(step(0, behind))
            .mul(this._waveTrailStrength);
        return this._waveColor.mul(front.add(trail).mul(this._waveIntensity).mul(this._waveFade));
    }

    public update(): void {
        this._origin.value.set(HornModel.originX, HornModel.originZ);
        this._waveRadius.value = HornModel.waveRadius;
        this._range.value = HornModel.range;
        this._reveal.value = HornModel.reveal;
        this._waveFade.value = this._getWaveFade();
    }

    private readonly _onParamChange = (): void => {
        this._applyParams();
    };

    public setupDebug(): void {
        const waveFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Horn wave');
        waveFolder
            .addBinding(this._waveColor, 'value', { label: 'waveColor', color: { type: 'float' } })
            .on('change', this._onParamChange);
        waveFolder
            .addBinding(this._params, 'waveIntensity', { min: 0, max: 10, step: 0.05 })
            .on('change', this._onParamChange);
        waveFolder
            .addBinding(this._params, 'frontStrength', { min: 0, max: 5, step: 0.05 })
            .on('change', this._onParamChange);
        waveFolder
            .addBinding(this._params, 'waveWidth', { min: 0.05, max: 10, step: 0.05 })
            .on('change', this._onParamChange);
        waveFolder
            .addBinding(this._params, 'waveTrail', { min: 0.1, max: 30, step: 0.1 })
            .on('change', this._onParamChange);
        const detailsFolder = waveFolder.addFolder({ title: 'Wave details', expanded: false });
        detailsFolder.addBinding(this._params, 'frontWidth', { min: 0.5, max: 40, step: 0.5 });
        detailsFolder.addBinding(this._params, 'edgeFade', { min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._params, 'waveTrailStrength', { min: 0, max: 2, step: 0.01 });
        detailsFolder.on('change', this._onParamChange);
    }
}

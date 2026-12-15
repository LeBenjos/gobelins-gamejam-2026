import HornModel from '@/models/HornModel';
import { Vector2 } from 'three';
import { float, renderGroup, smoothstep, step, uniform } from 'three/tsl';
import type { Node, UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface HornRevealParams {
    frontWidth: number;
    frontStrength: number;
    edgeFade: number;
}

export default class HornThreeShader {
    private static readonly _DEFAULT_PARAMS: HornRevealParams = {
        frontWidth: 6,
        frontStrength: 1.5,
        edgeFade: 0.2,
    };

    private readonly _params: HornRevealParams = { ...HornThreeShader._DEFAULT_PARAMS };
    private readonly _origin: UniformNode<'vec2', Vector2> = uniform(new Vector2()).setGroup(renderGroup);
    private readonly _waveRadius: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _range: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _reveal: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _frontWidth: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _frontStrength: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _edgeFade: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);

    constructor() {
        this._applyParams();
    }

    private _applyParams(): void {
        this._frontWidth.value = this._params.frontWidth;
        this._frontStrength.value = this._params.frontStrength;
        this._edgeFade.value = this._params.edgeFade;
    }

    public getRevealNode(position: Node<'vec3'>): Node<'float'> {
        const distance = position.xz.sub(this._origin).length();
        const inRange = float(1).sub(smoothstep(this._range.mul(float(1).sub(this._edgeFade)), this._range, distance));
        const passed = step(distance, this._waveRadius);
        const front = float(1).sub(smoothstep(0, this._frontWidth, distance.sub(this._waveRadius).abs()));
        return passed.add(front.mul(this._frontStrength)).mul(this._reveal).mul(inRange);
    }

    public update(): void {
        this._origin.value.set(HornModel.originX, HornModel.originZ);
        this._waveRadius.value = HornModel.waveRadius;
        this._range.value = HornModel.range;
        this._reveal.value = HornModel.reveal;
    }

    public setupDebug(folder: FolderApi): void {
        const revealFolder = folder.addFolder({ title: 'Horn Reveal', expanded: false });
        revealFolder.addBinding(this._params, 'frontWidth', { min: 0.5, max: 40, step: 0.5 });
        revealFolder.addBinding(this._params, 'frontStrength', { min: 0, max: 5, step: 0.05 });
        revealFolder.addBinding(this._params, 'edgeFade', { min: 0, max: 1, step: 0.01 });
        revealFolder.on('change', () => this._applyParams());
    }
}

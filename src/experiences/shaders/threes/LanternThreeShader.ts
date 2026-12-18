import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import BoatModel from '@/models/BoatModel';
import { Color, Vector3 } from 'three';
import { float, renderGroup, smoothstep, uniform } from 'three/tsl';
import type { Node, UniformNode } from 'three/webgpu';

interface LanternParams {
    radius: number;
    intensity: number;
    height: number;
    falloffPower: number;
}

export default class LanternThreeShader {
    private static readonly _DEFAULT_COLOR: number = 0xf4f4f4;
    private static readonly _DEFAULT_PARAMS: LanternParams = {
        radius: 3.5,
        intensity: 1.5,
        height: 2.5,
        falloffPower: 2,
    };

    private readonly _params: LanternParams = { ...LanternThreeShader._DEFAULT_PARAMS };
    private readonly _color: UniformNode<'color', Color> = uniform(
        new Color(LanternThreeShader._DEFAULT_COLOR)
    ).setGroup(renderGroup);
    private readonly _position: UniformNode<'vec3', Vector3> = uniform(new Vector3()).setGroup(renderGroup);
    private readonly _radius: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _intensity: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _falloffPower: UniformNode<'float', number> = uniform(2).setGroup(renderGroup);
    private readonly _falloffNodes = new Map<Node<'vec3'>, Node<'float'>>();

    constructor() {
        this._applyParams();
    }

    private _applyParams(): void {
        this._radius.value = this._params.radius;
        this._falloffPower.value = this._params.falloffPower;
    }

    public getFalloffNode(position: Node<'vec3'>): Node<'float'> {
        let falloff = this._falloffNodes.get(position);
        if (!falloff) {
            falloff = this._generateFalloffNode(position);
            this._falloffNodes.set(position, falloff);
        }
        return falloff;
    }

    private _generateFalloffNode(position: Node<'vec3'>): Node<'float'> {
        const distance = position.xz.distance(this._position.xz);
        return float(1)
            .sub(smoothstep(0, this._radius, distance))
            .pow(this._falloffPower);
    }

    public getLightNode(position: Node<'vec3'>, normal: Node<'vec3'>): Node<'vec3'> {
        const facing = normal.dot(this._position.sub(position).normalize()).max(0);
        return this._color.mul(this._intensity).mul(facing).mul(this.getFalloffNode(position));
    }

    public update(): void {
        this._position.value.set(BoatModel.x, this._params.height, BoatModel.z);
        this._intensity.value = this._params.intensity * (1 - BoatModel.sinkProgress);
    }

    private readonly _onParamChange = (): void => {
        this._applyParams();
    };

    public setupDebug(): void {
        const lanternFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Deck lantern');
        lanternFolder
            .addBinding(this._color, 'value', { label: 'color', color: { type: 'float' } })
            .on('change', this._onParamChange);
        lanternFolder
            .addBinding(this._params, 'intensity', { min: 0, max: 10, step: 0.05 })
            .on('change', this._onParamChange);
        lanternFolder
            .addBinding(this._params, 'radius', { min: 1, max: 30, step: 0.5 })
            .on('change', this._onParamChange);
        lanternFolder
            .addBinding(this._params, 'height', { min: 0, max: 8, step: 0.1 })
            .on('change', this._onParamChange);
        const detailsFolder = lanternFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'falloffPower', { min: 0.5, max: 6, step: 0.1 });
        detailsFolder.on('change', this._onParamChange);
    }

    public get position(): UniformNode<'vec3', Vector3> {
        return this._position;
    }
}

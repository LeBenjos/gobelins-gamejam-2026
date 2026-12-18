import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import StormModel from '@/models/StormModel';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import { Color } from 'three';
import { normalView, positionViewDirection, renderGroup, uniform } from 'three/tsl';
import type { Node, UniformNode } from 'three/webgpu';

interface SheenParams {
    intensity: number;
    power: number;
    ambient: number;
}

export default class SheenThreeShader {
    private static readonly _DEFAULT_COLOR: number = 0xc4ccd8;
    private static readonly _DEFAULT_PARAMS: SheenParams = {
        intensity: 0.6,
        power: 2.5,
        ambient: 0.3,
    };

    private readonly _lampBeam: LampBeamThreeShader;
    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _params: SheenParams = { ...SheenThreeShader._DEFAULT_PARAMS };
    private readonly _color: UniformNode<'color', Color> = uniform(new Color(SheenThreeShader._DEFAULT_COLOR)).setGroup(
        renderGroup
    );
    private readonly _intensity: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _power: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _ambient: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _flash: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);

    constructor(lampBeam: LampBeamThreeShader, noisyFog: NoisyFogThreeShader) {
        this._lampBeam = lampBeam;
        this._noisyFog = noisyFog;
        this._applyParams();
    }

    private _applyParams(): void {
        this._intensity.value = this._params.intensity;
        this._power.value = this._params.power;
        this._ambient.value = this._params.ambient;
    }

    public getSheenNode(position: Node<'vec3'>): Node<'vec3'> {
        const grazing = normalView.dot(positionViewDirection).abs().oneMinus();
        const light = this._ambient.add(this._lampBeam.getLightNode(position)).add(this._flash);
        const visibility = this._noisyFog.getVisibilityNode();
        return this._color.mul(grazing.pow(this._power).mul(light).mul(this._intensity).mul(visibility));
    }

    public update(): void {
        this._flash.value = StormModel.flash;
    }

    private readonly _onParamChange = (): void => {
        this._applyParams();
    };

    public setupDebug(): void {
        const sheenFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Sheen');
        sheenFolder.addBinding(this._color, 'value', { label: 'color', color: { type: 'float' } });
        sheenFolder
            .addBinding(this._params, 'intensity', { min: 0, max: 3, step: 0.01 })
            .on('change', this._onParamChange);
        sheenFolder
            .addBinding(this._params, 'ambient', { min: 0, max: 2, step: 0.01 })
            .on('change', this._onParamChange);
        const detailsFolder = sheenFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'power', { min: 0.5, max: 8, step: 0.1 });
        detailsFolder.on('change', this._onParamChange);
    }
}

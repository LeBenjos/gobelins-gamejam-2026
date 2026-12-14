import NoiseTextureUtils from '@/utils/NoiseTextureUtils';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import { Color, Vector3, type Data3DTexture } from 'three';
import { exp, float, fog, mix, positionView, positionWorld, renderGroup, texture3D, uniform } from 'three/tsl';
import type { Node, UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface NoisyFogParams {
    density: number;
    noiseScale: number;
    verticalScale: number;
    driftX: number;
    driftY: number;
    driftZ: number;
    noiseStrength: number;
    colorVariation: number;
    haze: number;
    hazeFalloff: number;
    beamClear: number;
}

export default class NoisyFogThreeShader {
    private static readonly _DEFAULT_COLOR: number = 0x050505;
    private static readonly _NOISE_TEXTURE_SIZE: number = 32;
    private static readonly _NOISE_PERIOD: number = 4;
    private static readonly _NOISE_OCTAVES: number = 3;
    private static readonly _NOISE_SEED: number = 3;
    private static readonly _DEFAULT_PARAMS: NoisyFogParams = {
        density: 0.04,
        noiseScale: 0.1,
        verticalScale: 2.4,
        driftX: 0.06,
        driftY: -0.02,
        driftZ: 0.035,
        noiseStrength: 0.9,
        colorVariation: 0.3,
        haze: 0.22,
        hazeFalloff: 0.2,
        beamClear: 0.88,
    };

    private readonly _params: NoisyFogParams = { ...NoisyFogThreeShader._DEFAULT_PARAMS };
    private readonly _color: UniformNode<'color', Color> = uniform(
        new Color(NoisyFogThreeShader._DEFAULT_COLOR)
    ).setGroup(renderGroup);
    private readonly _density: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _time: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _noiseScale: UniformNode<'vec3', Vector3> = uniform(new Vector3()).setGroup(renderGroup);
    private readonly _drift: UniformNode<'vec3', Vector3> = uniform(new Vector3()).setGroup(renderGroup);
    private readonly _noiseStrength: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _colorVariation: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _haze: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _hazeFalloff: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _beamClear: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _lampBeam: LampBeamThreeShader;
    private readonly _noiseTexture: Data3DTexture;
    private readonly _node: Node;

    constructor(lampBeam: LampBeamThreeShader) {
        this._lampBeam = lampBeam;
        this._applyParams();
        this._noiseTexture = this._generateNoiseTexture();
        this._node = this._generateNode();
    }

    private _applyParams(): void {
        const params = this._params;
        this._density.value = params.density;
        this._noiseScale.value.set(params.noiseScale, params.noiseScale * params.verticalScale, params.noiseScale);
        this._drift.value.set(params.driftX, params.driftY, params.driftZ);
        this._noiseStrength.value = params.noiseStrength;
        this._colorVariation.value = params.colorVariation;
        this._haze.value = params.haze;
        this._hazeFalloff.value = params.hazeFalloff;
        this._beamClear.value = params.beamClear;
    }

    private _generateNoiseTexture(): Data3DTexture {
        return NoiseTextureUtils.CreateFractal3D(
            NoisyFogThreeShader._NOISE_TEXTURE_SIZE,
            NoisyFogThreeShader._NOISE_PERIOD,
            NoisyFogThreeShader._NOISE_OCTAVES,
            NoisyFogThreeShader._NOISE_SEED
        );
    }

    public getNoiseNode(position: Node<'vec3'>): Node<'float'> {
        return texture3D(this._noiseTexture, position.div(NoisyFogThreeShader._NOISE_PERIOD)).r;
    }

    private _generateNode(): Node {
        const noisePosition = positionWorld.mul(this._noiseScale).add(this._drift.mul(this._time));
        const noise = this.getNoiseNode(noisePosition);
        const depth = positionView.z.negate().mul(float(1).add(this._noiseStrength.mul(noise.sub(0.5))));
        const distanceFactor = mix(
            this._getDistanceFactorNode(depth),
            this._getDistanceFactorNode(depth.mul(float(1).sub(this._beamClear))),
            this._lampBeam.getLightNode(positionWorld)
        );
        const haze = exp(positionWorld.y.max(0).negate().mul(this._hazeFalloff));
        const factor = distanceFactor.add(haze.mul(noise).mul(this._haze)).clamp(0, 1);
        const tint = float(1).add(this._colorVariation.mul(noise.sub(0.5)).mul(float(1).sub(factor)));
        return fog(this._color.mul(tint), factor);
    }

    private _getDistanceFactorNode(depth: Node<'float'>): Node<'float'> {
        const densityDepth = this._density.mul(depth);
        return float(1).sub(exp(densityDepth.mul(densityDepth).negate()));
    }

    public update(time: number): void {
        this._time.value = time;
    }

    public dispose(): void {
        this._noiseTexture.dispose();
    }

    public setupDebug(folder: FolderApi): void {
        const fogFolder = folder.addFolder({ title: 'Noisy Fog', expanded: false });
        fogFolder.addBinding(this._color, 'value', { label: 'color', color: { type: 'float' } });
        fogFolder.addBinding(this._params, 'density', { min: 0, max: 0.2, step: 0.001 });
        fogFolder.addBinding(this._params, 'noiseScale', { min: 0.01, max: 1, step: 0.01 });
        fogFolder.addBinding(this._params, 'verticalScale', { min: 0.1, max: 10, step: 0.1 });
        fogFolder.addBinding(this._params, 'noiseStrength', { min: 0, max: 2, step: 0.01 });
        fogFolder.addBinding(this._params, 'colorVariation', { min: 0, max: 2, step: 0.01 });
        fogFolder.addBinding(this._params, 'haze', { min: 0, max: 1, step: 0.01 });
        fogFolder.addBinding(this._params, 'hazeFalloff', { min: 0, max: 2, step: 0.01 });
        fogFolder.addBinding(this._params, 'beamClear', { min: 0, max: 1, step: 0.01 });
        fogFolder.on('change', () => this._applyParams());
    }

    public get node(): Node {
        return this._node;
    }

    public get color(): Color {
        return this._color.value;
    }

    public get colorNode(): UniformNode<'color', Color> {
        return this._color;
    }

    public get densityNode(): UniformNode<'float', number> {
        return this._density;
    }
}

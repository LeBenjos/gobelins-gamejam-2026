import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import { Color, InstancedBufferAttribute, type Vector3 } from 'three';
import {
    exp,
    float,
    instancedBufferAttribute,
    modelWorldMatrixInverse,
    output,
    smoothstep,
    step,
    uniform,
    uv,
    vec3,
    vec4,
} from 'three/tsl';
import { SpriteNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export interface SmokeThreeMaterialParameters {
    opacity: number;
    lifetime: number;
    drag: number;
    rise: number;
    growth: number;
    darkness: number;
    noiseScale: number;
    noiseSpeed: number;
    raggedness: number;
}

export default class SmokeThreeMaterial extends SpriteNodeMaterial {
    private static readonly _HIDDEN_BIRTH: number = -1e6;
    private static readonly _DEFAULT_COLOR: number = 0x020203;
    private static readonly _DEFAULT_PUFF_INNER_RADIUS: number = 0.1;
    private static readonly _DEFAULT_PUFF_OUTER_RADIUS: number = 0.5;
    private static readonly _DEFAULT_FADE_IN: number = 0.15;
    private static readonly _SEED_SPREAD: number = 13.7;

    private readonly _count: number;
    private readonly _origins: InstancedBufferAttribute;
    private readonly _velocities: InstancedBufferAttribute;
    private readonly _births: InstancedBufferAttribute;
    private readonly _sizes: InstancedBufferAttribute;
    private readonly _time: UniformNode<'float', number> = uniform(0);
    private readonly _opacity: UniformNode<'float', number>;
    private readonly _lifetime: UniformNode<'float', number>;
    private readonly _drag: UniformNode<'float', number>;
    private readonly _rise: UniformNode<'float', number>;
    private readonly _growth: UniformNode<'float', number>;
    private readonly _darkness: UniformNode<'float', number>;
    private readonly _noiseScale: UniformNode<'float', number>;
    private readonly _noiseSpeed: UniformNode<'float', number>;
    private readonly _raggedness: UniformNode<'float', number>;
    private readonly _color: UniformNode<'color', Color> = uniform(new Color(SmokeThreeMaterial._DEFAULT_COLOR));
    private readonly _puffInnerRadius: UniformNode<'float', number> = uniform(
        SmokeThreeMaterial._DEFAULT_PUFF_INNER_RADIUS
    );
    private readonly _puffOuterRadius: UniformNode<'float', number> = uniform(
        SmokeThreeMaterial._DEFAULT_PUFF_OUTER_RADIUS
    );
    private readonly _fadeIn: UniformNode<'float', number> = uniform(SmokeThreeMaterial._DEFAULT_FADE_IN);
    private _next = 0;
    private _lastBirth = SmokeThreeMaterial._HIDDEN_BIRTH;

    constructor(count: number, parameters: SmokeThreeMaterialParameters, noisyFog: NoisyFogThreeShader) {
        super({ transparent: true, depthWrite: false });
        this._count = count;
        this._origins = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
        this._velocities = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
        this._births = new InstancedBufferAttribute(new Float32Array(count), 1);
        this._sizes = new InstancedBufferAttribute(new Float32Array(count), 1);
        this._opacity = uniform(parameters.opacity);
        this._lifetime = uniform(parameters.lifetime);
        this._drag = uniform(parameters.drag);
        this._rise = uniform(parameters.rise);
        this._growth = uniform(parameters.growth);
        this._darkness = uniform(parameters.darkness);
        this._noiseScale = uniform(parameters.noiseScale);
        this._noiseSpeed = uniform(parameters.noiseSpeed);
        this._raggedness = uniform(parameters.raggedness);
        this._setupNodes(noisyFog);
        this.clear();
    }

    private _setupNodes(noisyFog: NoisyFogThreeShader): void {
        const birth = instancedBufferAttribute<'float'>(this._births, 'float');
        const age = this._time.sub(birth);
        const life = age.div(this._lifetime);
        const travel = float(1)
            .sub(exp(this._drag.negate().mul(age)))
            .div(this._drag);
        const center = instancedBufferAttribute<'vec3'>(this._origins, 'vec3')
            .add(instancedBufferAttribute<'vec3'>(this._velocities, 'vec3').mul(travel))
            .add(vec3(0, this._rise.mul(age), 0));
        this.positionNode = modelWorldMatrixInverse.mul(vec4(center, 1)).xyz;
        this.scaleNode = instancedBufferAttribute<'float'>(this._sizes, 'float')
            .mul(life.mul(this._growth).add(1))
            .mul(step(life, 1));
        this.colorNode = this._color;
        this.opacityNode = this._generateOpacityNode(life, birth, noisyFog);
        this.outputNode = vec4(output.rgb.mul(this._darkness), output.a);
    }

    private _generateOpacityNode(
        life: Node<'float'>,
        birth: Node<'float'>,
        noisyFog: NoisyFogThreeShader
    ): Node<'float'> {
        const noisePosition = vec3(
            uv().mul(this._noiseScale),
            birth.mul(SmokeThreeMaterial._SEED_SPREAD).add(life.mul(this._noiseSpeed))
        );
        const ragged = noisyFog.getNoiseNode(noisePosition).sub(0.5).mul(this._raggedness);
        const radius = uv().distance(0.5).add(ragged);
        const puff = float(1).sub(smoothstep(this._puffInnerRadius, this._puffOuterRadius, radius));
        const fade = smoothstep(0, this._fadeIn, life).mul(float(1).sub(life).clamp(0, 1));
        return puff.mul(fade).mul(this._opacity);
    }

    public emit(origin: Vector3, velocity: Vector3, size: number): void {
        const index = this._next;
        this._origins.setXYZ(index, origin.x, origin.y, origin.z);
        this._velocities.setXYZ(index, velocity.x, velocity.y, velocity.z);
        this._births.setX(index, this._time.value);
        this._sizes.setX(index, size);
        this._origins.needsUpdate = true;
        this._velocities.needsUpdate = true;
        this._births.needsUpdate = true;
        this._sizes.needsUpdate = true;
        this._next = (index + 1) % this._count;
        this._lastBirth = this._time.value;
    }

    public clear(): void {
        this._births.array.fill(SmokeThreeMaterial._HIDDEN_BIRTH);
        this._births.needsUpdate = true;
        this._lastBirth = SmokeThreeMaterial._HIDDEN_BIRTH;
    }

    public update(dt: number): void {
        this._time.value += dt;
    }

    public setupDebug(folder: FolderApi, title: string): void {
        const materialFolder = folder.addFolder({ title, expanded: false });
        materialFolder.addBinding(this._opacity, 'value', { label: 'opacity', min: 0, max: 1, step: 0.01 });
        materialFolder.addBinding(this._lifetime, 'value', { label: 'lifetime', min: 0.1, max: 8, step: 0.05 });
        materialFolder.addBinding(this._drag, 'value', { label: 'drag', min: 0.1, max: 10, step: 0.1 });
        materialFolder.addBinding(this._rise, 'value', { label: 'rise', min: 0, max: 5, step: 0.05 });
        materialFolder.addBinding(this._growth, 'value', { label: 'growth', min: 0, max: 5, step: 0.05 });
        materialFolder.addBinding(this._darkness, 'value', { label: 'darkness', min: 0, max: 1, step: 0.01 });
        materialFolder.addBinding(this._noiseScale, 'value', { label: 'noiseScale', min: 0.1, max: 10, step: 0.05 });
        materialFolder.addBinding(this._noiseSpeed, 'value', { label: 'noiseSpeed', min: 0, max: 5, step: 0.05 });
        materialFolder.addBinding(this._raggedness, 'value', { label: 'raggedness', min: 0, max: 2, step: 0.01 });
        materialFolder.addBinding(this._color, 'value', { label: 'color', color: { type: 'float' } });
        materialFolder.addBinding(this._puffInnerRadius, 'value', {
            label: 'puffInnerRadius',
            min: 0,
            max: 0.5,
            step: 0.01,
        });
        materialFolder.addBinding(this._puffOuterRadius, 'value', {
            label: 'puffOuterRadius',
            min: 0.05,
            max: 1,
            step: 0.01,
        });
        materialFolder.addBinding(this._fadeIn, 'value', { label: 'fadeIn', min: 0.01, max: 1, step: 0.01 });
    }

    public get isActive(): boolean {
        return this._time.value - this._lastBirth < this._lifetime.value;
    }
}

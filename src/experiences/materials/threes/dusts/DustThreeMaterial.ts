import SceneDepthThreeShader from '@/shaders/threes/SceneDepthThreeShader';
import NoiseTextureUtils from '@/utils/NoiseTextureUtils';
import { Color, InstancedBufferAttribute, type CanvasTexture, type Vector3 } from 'three';
import {
    exp,
    float,
    instancedBufferAttribute,
    mix,
    modelWorldMatrixInverse,
    smoothstep,
    step,
    texture,
    uniform,
    uv,
    vec3,
    vec4,
} from 'three/tsl';
import { SpriteNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export interface DustThreeMaterialParameters {
    color: number;
    opacity: number;
    lifetime: number;
    drag: number;
    growth: number;
    rise: number;
    spin: number;
    softDistance: number;
}

export default class DustThreeMaterial extends SpriteNodeMaterial {
    private static readonly _TEXTURE_SIZE: number = 64;
    private static readonly _TEXTURE_NOISE_SCALE: number = 5;
    private static readonly _TEXTURE_SEED: number = 23;
    private static readonly _HIDDEN_BIRTH: number = -1e6;
    private static readonly _DEFAULT_FADE_IN_END: number = 0.08;
    private static readonly _DEFAULT_FADE_OUT_POWER: number = 1.5;
    private static readonly _DEFAULT_GROWTH_EASE: number = 2;

    private readonly _count: number;
    private readonly _texture: CanvasTexture;
    private readonly _origins: InstancedBufferAttribute;
    private readonly _velocities: InstancedBufferAttribute;
    private readonly _births: InstancedBufferAttribute;
    private readonly _sizes: InstancedBufferAttribute;
    private readonly _rotations: InstancedBufferAttribute;
    private readonly _time: UniformNode<'float', number> = uniform(0);
    private readonly _color: UniformNode<'color', Color>;
    private readonly _opacity: UniformNode<'float', number>;
    private readonly _lifetime: UniformNode<'float', number>;
    private readonly _drag: UniformNode<'float', number>;
    private readonly _growth: UniformNode<'float', number>;
    private readonly _rise: UniformNode<'float', number>;
    private readonly _spin: UniformNode<'float', number>;
    private readonly _softDistance: UniformNode<'float', number>;
    private readonly _fadeInEnd: UniformNode<'float', number> = uniform(DustThreeMaterial._DEFAULT_FADE_IN_END);
    private readonly _fadeOutPower: UniformNode<'float', number> = uniform(DustThreeMaterial._DEFAULT_FADE_OUT_POWER);
    private readonly _growthEase: UniformNode<'float', number> = uniform(DustThreeMaterial._DEFAULT_GROWTH_EASE);
    private _next = 0;
    private _lastBirth = DustThreeMaterial._HIDDEN_BIRTH;

    constructor(count: number, parameters: DustThreeMaterialParameters) {
        super({ transparent: true, depthWrite: false });
        this._count = count;
        this._texture = this._generateTexture();
        this._origins = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
        this._velocities = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
        this._births = new InstancedBufferAttribute(new Float32Array(count), 1);
        this._sizes = new InstancedBufferAttribute(new Float32Array(count), 1);
        this._rotations = new InstancedBufferAttribute(
            Float32Array.from({ length: count }, () => Math.random() * Math.PI * 2),
            1
        );
        this._color = uniform(new Color(parameters.color));
        this._opacity = uniform(parameters.opacity);
        this._lifetime = uniform(parameters.lifetime);
        this._drag = uniform(parameters.drag);
        this._growth = uniform(parameters.growth);
        this._rise = uniform(parameters.rise);
        this._spin = uniform(parameters.spin);
        this._softDistance = uniform(parameters.softDistance);
        this._setupNodes();
        this.clear();
        this.addEventListener('dispose', this._onDispose);
    }

    private _generateTexture(): CanvasTexture {
        return NoiseTextureUtils.CreatePuff(
            DustThreeMaterial._TEXTURE_SIZE,
            DustThreeMaterial._TEXTURE_NOISE_SCALE,
            DustThreeMaterial._TEXTURE_SEED
        );
    }

    private _setupNodes(): void {
        const age = this._time.sub(instancedBufferAttribute<'float'>(this._births, 'float'));
        const life = age.div(this._lifetime);
        const travel = float(1)
            .sub(exp(this._drag.negate().mul(age)))
            .div(this._drag);
        const center = instancedBufferAttribute<'vec3'>(this._origins, 'vec3')
            .add(instancedBufferAttribute<'vec3'>(this._velocities, 'vec3').mul(travel))
            .add(vec3(0, this._rise.mul(age), 0));
        const easedLife = float(1).sub(float(1).sub(life).clamp(0, 1).pow(this._growthEase));
        this.positionNode = modelWorldMatrixInverse.mul(vec4(center, 1)).xyz;
        this.scaleNode = instancedBufferAttribute<'float'>(this._sizes, 'float')
            .mul(mix(1, this._growth, easedLife))
            .mul(step(life, 1));
        this.rotationNode = instancedBufferAttribute<'float'>(this._rotations, 'float').add(age.mul(this._spin));
        this.colorNode = this._color;
        this.opacityNode = this._generateOpacityNode(life);
    }

    private _generateOpacityNode(life: Node<'float'>): Node<'float'> {
        const fadeIn = smoothstep(0, this._fadeInEnd, life);
        const fadeOut = float(1).sub(life).clamp(0, 1).pow(this._fadeOutPower);
        const softness = SceneDepthThreeShader.getGapNode().div(this._softDistance).clamp(0, 1);
        return texture(this._texture, uv()).a.mul(this._opacity).mul(fadeIn).mul(fadeOut).mul(softness);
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
        this._births.array.fill(DustThreeMaterial._HIDDEN_BIRTH);
        this._births.needsUpdate = true;
        this._lastBirth = DustThreeMaterial._HIDDEN_BIRTH;
    }

    public update(dt: number): void {
        this._time.value += dt;
    }

    private readonly _onDispose = (): void => {
        this._texture.dispose();
    };

    public setupDebug(folder: FolderApi, title: string): void {
        const materialFolder = folder.addFolder({ title, expanded: false });
        materialFolder.addBinding(this._color, 'value', { label: 'color', color: { type: 'float' } });
        materialFolder.addBinding(this._opacity, 'value', { label: 'opacity', min: 0, max: 1, step: 0.01 });
        materialFolder.addBinding(this._lifetime, 'value', { label: 'lifetime', min: 0.2, max: 6, step: 0.1 });
        materialFolder.addBinding(this._drag, 'value', { label: 'drag', min: 0.1, max: 10, step: 0.1 });
        materialFolder.addBinding(this._growth, 'value', { label: 'growth', min: 1, max: 6, step: 0.1 });
        materialFolder.addBinding(this._rise, 'value', { label: 'rise', min: 0, max: 3, step: 0.05 });
        materialFolder.addBinding(this._spin, 'value', { label: 'spin', min: -3, max: 3, step: 0.05 });
        materialFolder.addBinding(this._softDistance, 'value', {
            label: 'softDistance',
            min: 0.05,
            max: 3,
            step: 0.05,
        });
        materialFolder.addBinding(this._fadeInEnd, 'value', { label: 'fadeInEnd', min: 0.01, max: 1, step: 0.01 });
        materialFolder.addBinding(this._fadeOutPower, 'value', { label: 'fadeOutPower', min: 0.1, max: 6, step: 0.05 });
        materialFolder.addBinding(this._growthEase, 'value', { label: 'growthEase', min: 0.2, max: 6, step: 0.05 });
    }

    public get isActive(): boolean {
        return this._time.value - this._lastBirth < this._lifetime.value;
    }

    public get count(): number {
        return this._count;
    }
}

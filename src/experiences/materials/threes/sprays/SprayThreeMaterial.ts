import { AdditiveBlending, InstancedBufferAttribute, type Vector3 } from 'three';
import {
    exp,
    float,
    instancedBufferAttribute,
    modelWorldMatrixInverse,
    smoothstep,
    step,
    uniform,
    uv,
    vec3,
    vec4,
} from 'three/tsl';
import { SpriteNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export interface SprayThreeMaterialParameters {
    opacity: number;
    lifetime: number;
    drag: number;
    gravity: number;
}

export default class SprayThreeMaterial extends SpriteNodeMaterial {
    private static readonly _HIDDEN_BIRTH: number = -1e6;
    private static readonly _DEFAULT_DROP_INNER_RADIUS: number = 0;
    private static readonly _DEFAULT_DROP_OUTER_RADIUS: number = 0.5;

    private readonly _count: number;
    private readonly _origins: InstancedBufferAttribute;
    private readonly _velocities: InstancedBufferAttribute;
    private readonly _births: InstancedBufferAttribute;
    private readonly _sizes: InstancedBufferAttribute;
    private readonly _time: UniformNode<'float', number> = uniform(0);
    private readonly _opacity: UniformNode<'float', number>;
    private readonly _lifetime: UniformNode<'float', number>;
    private readonly _drag: UniformNode<'float', number>;
    private readonly _gravity: UniformNode<'float', number>;
    private readonly _dropInnerRadius: UniformNode<'float', number> = uniform(
        SprayThreeMaterial._DEFAULT_DROP_INNER_RADIUS
    );
    private readonly _dropOuterRadius: UniformNode<'float', number> = uniform(
        SprayThreeMaterial._DEFAULT_DROP_OUTER_RADIUS
    );
    private _next = 0;
    private _lastBirth = SprayThreeMaterial._HIDDEN_BIRTH;

    constructor(count: number, parameters: SprayThreeMaterialParameters, color: Node<'vec3'>) {
        super({ transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false });
        this._count = count;
        this._origins = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
        this._velocities = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
        this._births = new InstancedBufferAttribute(new Float32Array(count), 1);
        this._sizes = new InstancedBufferAttribute(new Float32Array(count), 1);
        this._opacity = uniform(parameters.opacity);
        this._lifetime = uniform(parameters.lifetime);
        this._drag = uniform(parameters.drag);
        this._gravity = uniform(parameters.gravity);
        this._setupNodes(color);
        this.clear();
    }

    private _setupNodes(color: Node<'vec3'>): void {
        const age = this._time.sub(instancedBufferAttribute<'float'>(this._births, 'float'));
        const life = age.div(this._lifetime);
        const travel = float(1)
            .sub(exp(this._drag.negate().mul(age)))
            .div(this._drag);
        const fall = this._gravity.mul(age).mul(age).mul(0.5);
        const center = instancedBufferAttribute<'vec3'>(this._origins, 'vec3')
            .add(instancedBufferAttribute<'vec3'>(this._velocities, 'vec3').mul(travel))
            .sub(vec3(0, fall, 0));
        this.positionNode = modelWorldMatrixInverse.mul(vec4(center, 1)).xyz;
        this.scaleNode = instancedBufferAttribute<'float'>(this._sizes, 'float').mul(step(life, 1));
        this.colorNode = color;
        this.opacityNode = this._generateOpacityNode(life);
    }

    private _generateOpacityNode(life: Node<'float'>): Node<'float'> {
        const drop = float(1).sub(smoothstep(this._dropInnerRadius, this._dropOuterRadius, uv().distance(0.5)));
        const fadeOut = float(1).sub(life).clamp(0, 1);
        return drop.mul(fadeOut).mul(this._opacity);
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
        this._births.array.fill(SprayThreeMaterial._HIDDEN_BIRTH);
        this._births.needsUpdate = true;
        this._lastBirth = SprayThreeMaterial._HIDDEN_BIRTH;
    }

    public update(dt: number): void {
        this._time.value += dt;
    }

    public setupDebug(folder: FolderApi, title: string): void {
        const materialFolder = folder.addFolder({ title, expanded: false });
        materialFolder.addBinding(this._opacity, 'value', { label: 'opacity', min: 0, max: 1, step: 0.01 });
        materialFolder.addBinding(this._lifetime, 'value', { label: 'lifetime', min: 0.1, max: 3, step: 0.05 });
        materialFolder.addBinding(this._drag, 'value', { label: 'drag', min: 0.1, max: 10, step: 0.1 });
        materialFolder.addBinding(this._gravity, 'value', { label: 'gravity', min: 0, max: 30, step: 0.1 });
        materialFolder.addBinding(this._dropInnerRadius, 'value', {
            label: 'dropInnerRadius',
            min: 0,
            max: 0.5,
            step: 0.01,
        });
        materialFolder.addBinding(this._dropOuterRadius, 'value', {
            label: 'dropOuterRadius',
            min: 0.05,
            max: 1,
            step: 0.01,
        });
    }

    public get isActive(): boolean {
        return this._time.value - this._lastBirth < this._lifetime.value;
    }
}

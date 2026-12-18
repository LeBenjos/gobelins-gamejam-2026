import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import LampModel from '@/models/LampModel';
import NoiseTextureUtils from '@/utils/NoiseTextureUtils';
import { Vector2, Vector3, type CanvasTexture } from 'three';
import { atan, exp, float, Fn, If, renderGroup, smoothstep, step, texture, uniform, vec2 } from 'three/tsl';
import type { Node, UniformNode } from 'three/webgpu';

interface LampBeamParams {
    softness: number;
    edgeNoise: number;
    noiseScale: number;
    hotspot: number;
    coreRadius: number;
    glowFalloff: number;
    ringRadius: number;
    ringWidth: number;
    ringStrength: number;
    spillStrength: number;
    smudgeScale: number;
    smudgeStrength: number;
    glowCenterRatio: number;
}

interface BeamRadius {
    uv: Node<'vec2'>;
    radius: Node<'float'>;
    wobbledRadius: Node<'float'>;
}

export default class LampBeamThreeShader {
    private static readonly _MIN_DISTANCE: number = 0.001;
    private static readonly _MIN_REACH_DISTANCE: number = 1;
    private static readonly _MIN_POWER: number = 0.001;
    private static readonly _NOISE_TEXTURE_SIZE: number = 64;
    private static readonly _NOISE_TEXTURE_SCALE: number = 8;
    private static readonly _NOISE_TEXTURE_SEED: number = 5;
    private static readonly _NOISE_CENTER: number = 0.5;
    private static readonly _WORLD_UP: Vector3 = new Vector3(0, 1, 0);
    private static readonly _DEFAULT_PARAMS: LampBeamParams = {
        softness: 1,
        edgeNoise: 0.35,
        noiseScale: 0.6,
        hotspot: 1.5,
        coreRadius: 0.4,
        glowFalloff: 2.5,
        ringRadius: 0.8,
        ringWidth: 0.07,
        ringStrength: 0.4,
        spillStrength: 0.12,
        smudgeScale: 1.9,
        smudgeStrength: 0.35,
        glowCenterRatio: 0.6,
    };

    private readonly _params: LampBeamParams = { ...LampBeamThreeShader._DEFAULT_PARAMS };
    private readonly _pivot: UniformNode<'vec3', Vector3> = uniform(new Vector3()).setGroup(renderGroup);
    private readonly _glowCenter: UniformNode<'vec3', Vector3> = uniform(new Vector3()).setGroup(renderGroup);
    private readonly _direction: UniformNode<'vec3', Vector3> = uniform(new Vector3(0, 0, 1)).setGroup(renderGroup);
    private readonly _right: UniformNode<'vec3', Vector3> = uniform(new Vector3(1, 0, 0)).setGroup(renderGroup);
    private readonly _up: UniformNode<'vec3', Vector3> = uniform(new Vector3(0, 1, 0)).setGroup(renderGroup);
    private readonly _flatDirection: UniformNode<'vec2', Vector2> = uniform(new Vector2(0, 1)).setGroup(renderGroup);
    private readonly _coneTan: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _targetDistance: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _reach: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _power: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _softness: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _edgeNoise: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _noiseScale: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _hotspot: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _coreRadius: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _glowFalloff: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _ringRadius: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _ringWidth: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _ringStrength: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _spillRatio: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _spillStrength: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _smudgeScale: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _smudgeStrength: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _noiseTexture: CanvasTexture;
    private readonly _shapeNodes = new Map<Node<'vec3'>, Node<'float'>>();

    constructor() {
        this._applyParams();
        this._noiseTexture = this._generateNoiseTexture();
    }

    private _applyParams(): void {
        const params = this._params;
        this._softness.value = params.softness;
        this._edgeNoise.value = params.edgeNoise;
        this._noiseScale.value = params.noiseScale;
        this._hotspot.value = params.hotspot;
        this._coreRadius.value = params.coreRadius;
        this._glowFalloff.value = params.glowFalloff;
        this._ringRadius.value = params.ringRadius;
        this._ringWidth.value = params.ringWidth;
        this._ringStrength.value = params.ringStrength;
        this._spillStrength.value = params.spillStrength;
        this._smudgeScale.value = params.smudgeScale;
        this._smudgeStrength.value = params.smudgeStrength;
    }

    private _generateNoiseTexture(): CanvasTexture {
        return NoiseTextureUtils.CreateNoise(
            LampBeamThreeShader._NOISE_TEXTURE_SIZE,
            LampBeamThreeShader._NOISE_TEXTURE_SCALE,
            LampBeamThreeShader._NOISE_TEXTURE_SEED
        );
    }

    private _getBeamRadius(position: Node<'vec3'>): BeamRadius {
        const toPoint = position.sub(this._pivot);
        const along = toPoint.dot(this._direction);
        const lateral = toPoint.sub(this._direction.mul(along));
        const spread = along.max(LampBeamThreeShader._MIN_DISTANCE).mul(this._coneTan);
        const beamUv = vec2(lateral.dot(this._right), lateral.dot(this._up)).div(spread);
        const radius = beamUv.length().add(step(along, 0));
        const noise = texture(this._noiseTexture, beamUv.mul(this._noiseScale)).r;
        const wobble = float(1).add(this._edgeNoise.mul(noise.sub(LampBeamThreeShader._NOISE_CENTER)));
        return { uv: beamUv, radius, wobbledRadius: radius.mul(wobble) };
    }

    private _getRangeNode(position: Node<'vec3'>): Node<'float'> {
        const distance = this.getLampDistanceNode(position);
        return float(1).sub(smoothstep(this._targetDistance, this._reach, distance));
    }

    public getShapeNode(position: Node<'vec3'>): Node<'float'> {
        let shape = this._shapeNodes.get(position);
        if (!shape) {
            shape = this._generateShapeNode(position);
            this._shapeNodes.set(position, shape);
        }
        return shape;
    }

    private _generateShapeNode(position: Node<'vec3'>): Node<'float'> {
        return Fn(() => {
            const shape = float(0).toVar();
            If(this._power.greaterThan(0), () => {
                const { wobbledRadius } = this._getBeamRadius(position);
                const insideCone = float(1).sub(smoothstep(float(1).sub(this._softness), 1, wobbledRadius));
                shape.assign(insideCone.mul(this._getRangeNode(position)));
            });
            return shape;
        })();
    }

    public getLightMaskNode(position: Node<'vec3'>): Node<'float'> {
        const { uv, radius, wobbledRadius } = this._getBeamRadius(position);
        const insideCone = float(1).sub(smoothstep(float(1).sub(this._softness), 1, wobbledRadius));
        const core = float(1).sub(smoothstep(0, this._coreRadius, radius));
        const ringOffset = radius.sub(this._ringRadius).div(this._ringWidth);
        const ring = exp(ringOffset.mul(ringOffset).negate()).mul(this._ringStrength);
        const reflector = insideCone.mul(float(1).add(this._hotspot.mul(core)).add(ring));
        const spill = float(1)
            .sub(smoothstep(1, this._spillRatio, radius))
            .mul(this._spillStrength);
        const smudgeNoise = texture(
            this._noiseTexture,
            uv.mul(this._smudgeScale).add(LampBeamThreeShader._NOISE_CENTER)
        ).r;
        const smudge = float(1).sub(this._smudgeStrength.mul(smudgeNoise));
        return reflector.add(spill).mul(smudge).mul(this._getRangeNode(position));
    }

    public getGlowNode(position: Node<'vec3'>): Node<'float'> {
        const { radius } = this._getBeamRadius(position);
        const glow = exp(radius.mul(radius).mul(this._glowFalloff).negate());
        return this._power.mul(glow).mul(this._getRangeNode(position));
    }

    public getLampDistanceNode(position: Node<'vec3'>): Node<'float'> {
        return position.sub(this._pivot).length();
    }

    public getLightNode(position: Node<'vec3'>): Node<'float'> {
        return this._power.mul(this.getShapeNode(position));
    }

    public getReachNode(center: Node<'vec2'>, radius: Node<'float'>): Node<'float'> {
        const toCenter = center.sub(this._pivot.xz);
        const distance = toCenter.length();
        const along = toCenter.dot(this._flatDirection);
        const side = toCenter.sub(this._flatDirection.mul(along)).length();
        const angle = atan(side.div(along.max(LampBeamThreeShader._MIN_DISTANCE)));
        const coneAngle = atan(this._coneTan.mul(float(1).add(this._edgeNoise)));
        const angularRadius = atan(radius.div(distance.max(LampBeamThreeShader._MIN_REACH_DISTANCE)));
        return step(angle, coneAngle.add(angularRadius))
            .mul(step(distance.sub(radius), this._reach))
            .mul(step(LampBeamThreeShader._MIN_POWER, this._power));
    }

    public update(): void {
        const forwardX = Math.sin(LampModel.angle);
        const forwardZ = Math.cos(LampModel.angle);
        const height = LampModel.pivotHeight;
        const direction = this._direction.value;
        this._pivot.value.set(LampModel.pivotX, height, LampModel.pivotZ);
        direction.set(forwardX * LampModel.distance, -height, forwardZ * LampModel.distance).normalize();
        this._right.value.crossVectors(direction, LampBeamThreeShader._WORLD_UP).normalize();
        this._up.value.crossVectors(this._right.value, direction);
        this._glowCenter.value
            .copy(this._pivot.value)
            .addScaledVector(direction, LampModel.distance * this._params.glowCenterRatio);
        this._flatDirection.value.set(forwardX, forwardZ);
        this._coneTan.value = Math.tan(LampModel.coneAngle);
        this._spillRatio.value = LampModel.spillRatio;
        this._targetDistance.value = LampModel.distance;
        this._reach.value = LampModel.reach;
        this._power.value = LampModel.power;
    }

    public dispose(): void {
        this._noiseTexture.dispose();
    }

    public setupDebug(): void {
        const lampFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Lamp');
        const beamFolder = lampFolder.addFolder({ title: 'Beam in the mist', expanded: false });
        beamFolder.addBinding(this._params, 'softness', { min: 0, max: 1, step: 0.01 });
        beamFolder.addBinding(this._params, 'edgeNoise', { min: 0, max: 1, step: 0.01 });
        beamFolder.addBinding(this._params, 'hotspot', { min: 0, max: 5, step: 0.05 });
        beamFolder.addBinding(this._params, 'ringStrength', { min: 0, max: 2, step: 0.05 });
        beamFolder.addBinding(this._params, 'spillStrength', { min: 0, max: 1, step: 0.01 });
        beamFolder.addBinding(this._params, 'smudgeStrength', { min: 0, max: 1, step: 0.01 });
        const detailsFolder = beamFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'noiseScale', { min: 0.05, max: 4, step: 0.05 });
        detailsFolder.addBinding(this._params, 'coreRadius', { min: 0.05, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._params, 'glowFalloff', { min: 0.5, max: 10, step: 0.1 });
        detailsFolder.addBinding(this._params, 'ringRadius', { min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._params, 'ringWidth', { min: 0.01, max: 0.5, step: 0.01 });
        detailsFolder.addBinding(this._params, 'smudgeScale', { min: 0.1, max: 6, step: 0.1 });
        detailsFolder.addBinding(this._params, 'glowCenterRatio', { min: 0, max: 1.5, step: 0.01 });
        beamFolder.on('change', () => this._applyParams());
    }

    public get pivot(): UniformNode<'vec3', Vector3> {
        return this._pivot;
    }

    public get glowCenter(): UniformNode<'vec3', Vector3> {
        return this._glowCenter;
    }

    public get coneTan(): UniformNode<'float', number> {
        return this._coneTan;
    }

    public get power(): UniformNode<'float', number> {
        return this._power;
    }
}

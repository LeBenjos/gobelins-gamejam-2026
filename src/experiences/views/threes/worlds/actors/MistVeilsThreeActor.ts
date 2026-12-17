import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import { ThreeLayerId } from '@/constants/ThreeLayerId';
import { ZoneId } from '@/constants/ZoneId';
import ViewpointModel from '@/models/ViewpointModel';
import StormModel from '@/models/StormModel';
import ZoneModel from '@/models/ZoneModel';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import SceneDepthThreeShader from '@/shaders/threes/SceneDepthThreeShader';
import NoiseTextureUtils from '@/utils/NoiseTextureUtils';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { Color, InstancedBufferAttribute, MathUtils, Sprite, type CanvasTexture } from 'three';
import {
    cameraViewMatrix,
    cameraWorldMatrix,
    densityFogFactor,
    float,
    instancedBufferAttribute,
    instancedDynamicBufferAttribute,
    mix,
    positionView,
    smoothstep,
    step,
    texture,
    uniform,
    uv,
    vec4,
} from 'three/tsl';
import { SpriteNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface MistVeilsParams {
    minSize: number;
    maxSize: number;
    ahead: number;
    minRadius: number;
    maxRadius: number;
    minHeight: number;
    maxHeight: number;
    recycleDistance: number;
    behind: number;
    drift: number;
    fogZoneOpacity: number;
}

export default class MistVeilsThreeActor extends ThreeActorBase {
    private static readonly _COUNT: number = 64;
    private static readonly _MIN_SPEED: number = 0.3;
    private static readonly _MAX_SPEED: number = 1.1;
    private static readonly _HIDDEN_DISTANCE: number = 1e5;
    private static readonly _TEXTURE_SIZE: number = 128;
    private static readonly _TEXTURE_NOISE_SCALE: number = 8;
    private static readonly _TEXTURE_SEED: number = 2;
    private static readonly _DEFAULT_COLOR: number = 0x9a9a9a;
    private static readonly _DEFAULT_OPACITY: number = 0.7;
    private static readonly _DEFAULT_AMBIENT_VISIBILITY: number = 0;
    private static readonly _DEFAULT_NEAR_FADE_START: number = 3;
    private static readonly _DEFAULT_NEAR_FADE_END: number = 14;
    private static readonly _DEFAULT_NEAR_CULL_RATIO: number = 0.25;
    private static readonly _DEFAULT_SOFT_DISTANCE: number = 2.5;
    private static readonly _DEFAULT_GLARE_STRENGTH: number = 3;
    private static readonly _DEFAULT_GLARE_DISTANCE: number = 12;
    private static readonly _DEFAULT_PARAMS: MistVeilsParams = {
        minSize: 8,
        maxSize: 22,
        ahead: 22,
        minRadius: 9,
        maxRadius: 55,
        minHeight: 0.5,
        maxHeight: 4,
        recycleDistance: 62,
        behind: 24,
        drift: 0.5,
        fogZoneOpacity: 10,
    };

    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _lampBeam: LampBeamThreeShader;
    private readonly _lampShadow: Node<'vec3'>;
    private readonly _params: MistVeilsParams = { ...MistVeilsThreeActor._DEFAULT_PARAMS };
    private readonly _color: UniformNode<'color', Color> = uniform(new Color(MistVeilsThreeActor._DEFAULT_COLOR));
    private readonly _opacity: UniformNode<'float', number> = uniform(MistVeilsThreeActor._DEFAULT_OPACITY);
    private readonly _zoneOpacity: UniformNode<'float', number> = uniform(1);
    private readonly _ambientVisibility: UniformNode<'float', number> = uniform(
        MistVeilsThreeActor._DEFAULT_AMBIENT_VISIBILITY
    );
    private readonly _nearFadeStart: UniformNode<'float', number> = uniform(
        MistVeilsThreeActor._DEFAULT_NEAR_FADE_START
    );
    private readonly _nearFadeEnd: UniformNode<'float', number> = uniform(MistVeilsThreeActor._DEFAULT_NEAR_FADE_END);
    private readonly _nearCullRatio: UniformNode<'float', number> = uniform(
        MistVeilsThreeActor._DEFAULT_NEAR_CULL_RATIO
    );
    private readonly _softDistance: UniformNode<'float', number> = uniform(MistVeilsThreeActor._DEFAULT_SOFT_DISTANCE);
    private readonly _glareStrength: UniformNode<'float', number> = uniform(
        MistVeilsThreeActor._DEFAULT_GLARE_STRENGTH
    );
    private readonly _glareDistance: UniformNode<'float', number> = uniform(
        MistVeilsThreeActor._DEFAULT_GLARE_DISTANCE
    );
    private readonly _positions = new InstancedBufferAttribute(new Float32Array(MistVeilsThreeActor._COUNT * 3), 3);
    private readonly _scales = new InstancedBufferAttribute(new Float32Array(MistVeilsThreeActor._COUNT), 1);
    private readonly _rotations = new InstancedBufferAttribute(
        Float32Array.from({ length: MistVeilsThreeActor._COUNT }, () => Math.random() * Math.PI * 2),
        1
    );
    private readonly _speeds = Float32Array.from({ length: MistVeilsThreeActor._COUNT }, () =>
        MathUtils.randFloat(MistVeilsThreeActor._MIN_SPEED, MistVeilsThreeActor._MAX_SPEED)
    );
    private readonly _texture: CanvasTexture;
    private readonly _material: SpriteNodeMaterial;
    private readonly _sprite: Sprite;

    constructor(noisyFog: NoisyFogThreeShader, lampBeam: LampBeamThreeShader, lampShadow: Node<'vec3'>) {
        super();
        this._noisyFog = noisyFog;
        this._lampBeam = lampBeam;
        this._lampShadow = lampShadow;
        this._texture = this._generateTexture();
        this._material = this._generateMaterial();
        this._sprite = this._generateSprite();
    }

    private _generateTexture(): CanvasTexture {
        return NoiseTextureUtils.CreatePuff(
            MistVeilsThreeActor._TEXTURE_SIZE,
            MistVeilsThreeActor._TEXTURE_NOISE_SCALE,
            MistVeilsThreeActor._TEXTURE_SEED
        );
    }

    private _generateMaterial(): SpriteNodeMaterial {
        const material = new SpriteNodeMaterial({ transparent: true, depthWrite: false, fog: false });
        const center = instancedDynamicBufferAttribute<'vec3'>(this._positions, 'vec3');
        const size = instancedDynamicBufferAttribute<'float'>(this._scales, 'float');
        material.positionNode = center;
        const centerDepth = cameraViewMatrix.mul(vec4(center, 1)).z.negate();
        const visible = step(mix(this._nearFadeStart, this._nearFadeEnd, this._nearCullRatio), centerDepth);
        material.scaleNode = size.mul(this._lampBeam.getReachNode(center.xz, size.mul(0.5))).mul(visible);
        material.rotationNode = instancedBufferAttribute(this._rotations);
        const worldPosition = cameraWorldMatrix.mul(vec4(positionView, 1)).xyz;
        const glare = float(1).sub(
            smoothstep(0, this._glareDistance, this._lampBeam.getLampDistanceNode(worldPosition))
        );
        const fogAmount = densityFogFactor(this._noisyFog.densityNode).mul(float(1).sub(glare));
        material.colorNode = mix(this._color, this._noisyFog.colorNode, fogAmount);
        material.receivedShadowPositionNode = worldPosition;
        material.opacityNode = this._generateOpacityNode(worldPosition, glare);
        return material;
    }

    private _generateOpacityNode(worldPosition: Node<'vec3'>, glare: Node<'float'>): Node<'float'> {
        const occlusion = this._lampShadow.x;
        const light = this._lampBeam.getGlowNode(worldPosition).mul(occlusion).add(this._ambientVisibility).min(1);
        const nearFade = smoothstep(this._nearFadeStart, this._nearFadeEnd, positionView.z.negate());
        const softness = SceneDepthThreeShader.getGapNode().div(this._softDistance).clamp(0, 1);
        const glareBoost = float(1).add(this._glareStrength.mul(glare));
        return texture(this._texture, uv())
            .a.mul(this._opacity)
            .mul(this._zoneOpacity)
            .mul(light)
            .mul(glareBoost)
            .mul(nearFade)
            .mul(softness)
            .min(1);
    }

    private _generateSprite(): Sprite {
        const sprite = new Sprite(this._material);
        sprite.count = MistVeilsThreeActor._COUNT;
        sprite.frustumCulled = false;
        sprite.layers.set(ThreeLayerId.SOFT);
        this.add(sprite);
        return sprite;
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        for (let index = 0; index < MistVeilsThreeActor._COUNT; index++) {
            this._positions.setXYZ(index, MistVeilsThreeActor._HIDDEN_DISTANCE, 0, 0);
        }
        this._positions.needsUpdate = true;
    }

    private _placeAhead(index: number, forwardX: number, forwardZ: number): void {
        const { ahead, minRadius, maxRadius, minHeight, maxHeight, minSize, maxSize } = this._params;
        const angle = Math.random() * Math.PI * 2;
        const radius = MathUtils.randFloat(minRadius, maxRadius);
        this._positions.setXYZ(
            index,
            ViewpointModel.x + forwardX * ahead + Math.cos(angle) * radius,
            MathUtils.randFloat(minHeight, maxHeight),
            ViewpointModel.z + forwardZ * ahead + Math.sin(angle) * radius
        );
        this._scales.setX(index, MathUtils.randFloat(minSize, maxSize));
        this._scales.needsUpdate = true;
    }

    public override update(dt: number): void {
        super.update(dt);
        const { recycleDistance, behind, drift, fogZoneOpacity } = this._params;
        this._zoneOpacity.value = MathUtils.lerp(1, fogZoneOpacity, ZoneModel.getBoatWeight(ZoneId.FOG));
        const forwardX = Math.sin(ViewpointModel.heading);
        const forwardZ = Math.cos(ViewpointModel.heading);
        const windX = Math.sin(StormModel.windAngle);
        const windZ = Math.cos(StormModel.windAngle);
        for (let index = 0; index < MistVeilsThreeActor._COUNT; index++) {
            const deltaX = this._positions.getX(index) - ViewpointModel.x;
            const deltaZ = this._positions.getZ(index) - ViewpointModel.z;
            const isFar = deltaX * deltaX + deltaZ * deltaZ > recycleDistance * recycleDistance;
            const isBehind = deltaX * forwardX + deltaZ * forwardZ < -behind;
            if (isFar || isBehind) this._placeAhead(index, forwardX, forwardZ);
            const step = (this._speeds[index] ?? 0) * drift * dt;
            this._positions.setX(index, this._positions.getX(index) + windX * step);
            this._positions.setZ(index, this._positions.getZ(index) + windZ * step);
        }
        this._positions.needsUpdate = true;
    }

    public override dispose(): void {
        this._texture.dispose();
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const veilsFolder = folder.addFolder({ title: 'Mist Veils', expanded: false });
        super.setupDebug(veilsFolder);
        veilsFolder.addBinding(this._sprite, 'visible');
        this._setupSeaDebug();
        this._setupFogZoneDebug();
    }

    private _setupSeaDebug(): void {
        const seaFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Mist veils');
        seaFolder.addBinding(this._color, 'value', { label: 'color', color: { type: 'float' } });
        seaFolder.addBinding(this._opacity, 'value', { label: 'opacity', min: 0, max: 1, step: 0.01 });
        seaFolder.addBinding(this._sprite, 'count', { min: 0, max: MistVeilsThreeActor._COUNT, step: 1 });
        seaFolder.addBinding(this._params, 'minSize', { min: 1, max: 80, step: 1 });
        seaFolder.addBinding(this._params, 'maxSize', { min: 1, max: 80, step: 1 });
        seaFolder.addBinding(this._ambientVisibility, 'value', {
            label: 'ambientVisibility',
            min: 0,
            max: 1,
            step: 0.01,
        });
        seaFolder.addBinding(this._glareStrength, 'value', { label: 'glareStrength', min: 0, max: 10, step: 0.1 });
        seaFolder.addBinding(this._params, 'drift', { min: 0, max: 5, step: 0.05 });
        const detailsFolder = seaFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._nearFadeStart, 'value', { label: 'nearFadeStart', min: 0, max: 30, step: 0.5 });
        detailsFolder.addBinding(this._nearFadeEnd, 'value', { label: 'nearFadeEnd', min: 0, max: 60, step: 0.5 });
        detailsFolder.addBinding(this._nearCullRatio, 'value', { label: 'nearCullRatio', min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._softDistance, 'value', { label: 'softDistance', min: 0.1, max: 10, step: 0.1 });
        detailsFolder.addBinding(this._glareDistance, 'value', { label: 'glareDistance', min: 1, max: 40, step: 0.5 });
        detailsFolder.addBinding(this._params, 'ahead', { min: 0, max: 80, step: 1 });
        detailsFolder.addBinding(this._params, 'minRadius', { min: 0, max: 120, step: 1 });
        detailsFolder.addBinding(this._params, 'maxRadius', { min: 1, max: 120, step: 1 });
        detailsFolder.addBinding(this._params, 'minHeight', { min: -2, max: 20, step: 0.1 });
        detailsFolder.addBinding(this._params, 'maxHeight', { min: -2, max: 20, step: 0.1 });
        detailsFolder.addBinding(this._params, 'recycleDistance', { min: 10, max: 200, step: 1 });
        detailsFolder.addBinding(this._params, 'behind', { min: 0, max: 100, step: 1 });
    }

    private _setupFogZoneDebug(): void {
        const fogFolder = DebugManager.getSectionFolder(DebugSectionId.FOG, 'Mist veils');
        fogFolder.addBinding(this._params, 'fogZoneOpacity', { min: 1, max: 10, step: 0.1 });
    }
}

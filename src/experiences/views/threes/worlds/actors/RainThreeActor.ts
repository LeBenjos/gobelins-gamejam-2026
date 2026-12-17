import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import ViewpointModel from '@/models/ViewpointModel';
import StormModel from '@/models/StormModel';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { AdditiveBlending, Color, Sprite, Vector3 } from 'three';
import {
    abs,
    atan,
    cameraPosition,
    cameraViewMatrix,
    dot,
    float,
    hash,
    instanceIndex,
    min,
    mod,
    positionView,
    positionWorld,
    sin,
    smoothstep,
    uniform,
    uv,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { SpriteNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface RainParams {
    ahead: number;
    fallSpeed: number;
    windFactor: number;
}

export default class RainThreeActor extends ThreeActorBase {
    private static readonly _MAX_COUNT: number = 12000;
    private static readonly _BOX_SIZE: Vector3 = new Vector3(36, 14, 36);
    private static readonly _UP: Vector3 = new Vector3(0, 1, 0);
    private static readonly _BOX_BOTTOM: number = -1;
    private static readonly _SEED_Y: number = 7919;
    private static readonly _SEED_Z: number = 104729;
    private static readonly _SEED_SPEED: number = 1299709;
    private static readonly _DEFAULT_COLOR: number = 0xb4b4b4;
    private static readonly _DEFAULT_OPACITY: number = 0.8;
    private static readonly _DEFAULT_LENGTH: number = 0.7;
    private static readonly _DEFAULT_WIDTH: number = 0.018;
    private static readonly _DEFAULT_SPEED_SPREAD: number = 0.2;
    private static readonly _DEFAULT_LANTERN_STRENGTH: number = 1;
    private static readonly _DEFAULT_LANTERN_REACH: number = 1.5;
    private static readonly _DEFAULT_BEAM_STRENGTH: number = 2;
    private static readonly _DEFAULT_FLASH_STRENGTH: number = 1.5;
    private static readonly _DEFAULT_LIGHTHOUSE_AMBIENT: number = 0.15;
    private static readonly _DEFAULT_LIGHTHOUSE_BACKLIGHT: number = 1.5;
    private static readonly _DEFAULT_LIGHTHOUSE_SHARPNESS: number = 6;
    private static readonly _DEFAULT_LIGHTHOUSE_REACH: number = 120;
    private static readonly _DEFAULT_NEAR_FADE_START: number = 0.8;
    private static readonly _DEFAULT_NEAR_FADE_END: number = 2.5;
    private static readonly _DEFAULT_EDGE_FADE: number = 4;
    private static readonly _DEFAULT_PARAMS: RainParams = {
        ahead: 10,
        fallSpeed: 9,
        windFactor: 2.5,
    };

    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _lampBeam: LampBeamThreeShader;
    private readonly _lantern: LanternThreeShader;
    private readonly _params: RainParams = { ...RainThreeActor._DEFAULT_PARAMS };
    private readonly _color: UniformNode<'color', Color> = uniform(new Color(RainThreeActor._DEFAULT_COLOR));
    private readonly _opacity: UniformNode<'float', number> = uniform(RainThreeActor._DEFAULT_OPACITY);
    private readonly _length: UniformNode<'float', number> = uniform(RainThreeActor._DEFAULT_LENGTH);
    private readonly _width: UniformNode<'float', number> = uniform(RainThreeActor._DEFAULT_WIDTH);
    private readonly _speedSpread: UniformNode<'float', number> = uniform(RainThreeActor._DEFAULT_SPEED_SPREAD);
    private readonly _lanternStrength: UniformNode<'float', number> = uniform(RainThreeActor._DEFAULT_LANTERN_STRENGTH);
    private readonly _lanternReach: UniformNode<'float', number> = uniform(RainThreeActor._DEFAULT_LANTERN_REACH);
    private readonly _beamStrength: UniformNode<'float', number> = uniform(RainThreeActor._DEFAULT_BEAM_STRENGTH);
    private readonly _flashStrength: UniformNode<'float', number> = uniform(RainThreeActor._DEFAULT_FLASH_STRENGTH);
    private readonly _lighthouseAmbient: UniformNode<'float', number> = uniform(
        RainThreeActor._DEFAULT_LIGHTHOUSE_AMBIENT
    );
    private readonly _lighthouseBacklight: UniformNode<'float', number> = uniform(
        RainThreeActor._DEFAULT_LIGHTHOUSE_BACKLIGHT
    );
    private readonly _lighthouseSharpness: UniformNode<'float', number> = uniform(
        RainThreeActor._DEFAULT_LIGHTHOUSE_SHARPNESS
    );
    private readonly _lighthouseReach: UniformNode<'float', number> = uniform(RainThreeActor._DEFAULT_LIGHTHOUSE_REACH);
    private readonly _nearFadeStart: UniformNode<'float', number> = uniform(RainThreeActor._DEFAULT_NEAR_FADE_START);
    private readonly _nearFadeEnd: UniformNode<'float', number> = uniform(RainThreeActor._DEFAULT_NEAR_FADE_END);
    private readonly _edgeFade: UniformNode<'float', number> = uniform(RainThreeActor._DEFAULT_EDGE_FADE);
    private readonly _center: UniformNode<'vec3', Vector3> = uniform(new Vector3());
    private readonly _offset: UniformNode<'vec3', Vector3> = uniform(new Vector3());
    private readonly _velocity: UniformNode<'vec3', Vector3> = uniform(new Vector3(0, -1, 0));
    private readonly _worldAnchor: UniformNode<'float', number> = uniform(1);
    private readonly _localVelocity = new Vector3();
    private readonly _material: SpriteNodeMaterial;
    private readonly _sprite: Sprite;

    constructor(noisyFog: NoisyFogThreeShader, lampBeam: LampBeamThreeShader, lantern: LanternThreeShader) {
        super();
        this._noisyFog = noisyFog;
        this._lampBeam = lampBeam;
        this._lantern = lantern;
        this._material = this._generateMaterial();
        this._sprite = this._generateSprite();
    }

    private _generateMaterial(): SpriteNodeMaterial {
        const material = new SpriteNodeMaterial({
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            fog: false,
        });
        const size = vec3(RainThreeActor._BOX_SIZE);
        const halfSize = size.mul(0.5);
        const anchor = this._center.sub(halfSize).mul(this._worldAnchor);
        const local = this._generateLocalNode(size, anchor);
        material.positionNode = local.sub(halfSize);
        material.scaleNode = vec2(this._width, this._length);
        material.rotationNode = this._generateRotationNode();
        material.colorNode = this._generateColorNode();
        material.opacityNode = this._generateOpacityNode(varying(this._generateEdgeFadeNode(local, size)));
        return material;
    }

    private _generateLocalNode(size: Node<'vec3'>, anchor: Node<'vec3'>): Node<'vec3'> {
        const seed = vec3(
            hash(instanceIndex),
            hash(instanceIndex.add(RainThreeActor._SEED_Y)),
            hash(instanceIndex.add(RainThreeActor._SEED_Z))
        );
        const speedScale = float(1).add(
            hash(instanceIndex.add(RainThreeActor._SEED_SPEED)).mul(2).sub(1).mul(this._speedSpread)
        );
        return mod(seed.mul(size).add(this._offset.mul(speedScale)).sub(anchor), size);
    }

    private _generateRotationNode(): Node<'float'> {
        const direction = cameraViewMatrix.mul(vec4(this._velocity, 0)).xy;
        return atan(direction.x.negate(), direction.y);
    }

    private _generateColorNode(): Node<'vec3'> {
        const lantern = this._generateLanternNode();
        const beam = this._lampBeam.getLightNode(positionWorld).mul(this._beamStrength);
        const flash = this._noisyFog.flashNode.mul(this._flashStrength);
        return this._color
            .mul(lantern.add(beam))
            .add(this._generateLighthouseNode().mul(this._color))
            .add(flash)
            .mul(this._noisyFog.getVisibilityNode());
    }

    private _generateLighthouseNode(): Node<'vec3'> {
        const center = this._noisyFog.glowCenterNode;
        const viewDirection = positionWorld.sub(cameraPosition).normalize();
        const lightDirection = center.sub(cameraPosition).normalize();
        const backlight = dot(viewDirection, lightDirection)
            .max(0)
            .pow(this._lighthouseSharpness)
            .mul(this._lighthouseBacklight);
        const falloff = float(1).sub(smoothstep(0, this._lighthouseReach, positionWorld.distance(center)));
        return this._noisyFog.glowColorNode.mul(backlight.add(this._lighthouseAmbient)).mul(falloff);
    }

    private _generateLanternNode(): Node<'float'> {
        const aboveLantern = positionWorld.y.sub(this._lantern.position.y);
        const heightFade = float(1).sub(smoothstep(0, this._lanternReach, aboveLantern));
        return this._lantern.getFalloffNode(positionWorld).mul(heightFade).mul(this._lanternStrength);
    }

    private _generateEdgeFadeNode(local: Node<'vec3'>, size: Node<'vec3'>): Node<'float'> {
        const fromStart = min(local.x, local.z);
        const fromEnd = min(size.x.sub(local.x), size.z.sub(local.z));
        return smoothstep(0, this._edgeFade, min(fromStart, fromEnd));
    }

    private _generateOpacityNode(edgeFade: Node<'float'>): Node<'float'> {
        const across = float(1).sub(abs(uv().x.mul(2).sub(1)));
        const along = sin(uv().y.mul(Math.PI));
        const nearFade = smoothstep(this._nearFadeStart, this._nearFadeEnd, positionView.z.negate());
        return across.mul(along).mul(nearFade).mul(edgeFade).mul(this._opacity);
    }

    private _generateSprite(): Sprite {
        const sprite = new Sprite(this._material);
        sprite.count = 0;
        sprite.frustumCulled = false;
        sprite.visible = false;
        this.add(sprite);
        return sprite;
    }

    private _updateVolume(dt: number): void {
        const { ahead, fallSpeed, windFactor } = this._params;
        const centerY = RainThreeActor._BOX_BOTTOM + RainThreeActor._BOX_SIZE.y / 2;
        this._center.value.set(
            ViewpointModel.x + Math.sin(ViewpointModel.heading) * ahead,
            centerY,
            ViewpointModel.z + Math.cos(ViewpointModel.heading) * ahead
        );
        this._velocity.value.set(StormModel.windX * windFactor, -fallSpeed, StormModel.windZ * windFactor);
        this._followViewpoint();
        this._localVelocity.copy(this._velocity.value).applyAxisAngle(RainThreeActor._UP, -this._sprite.rotation.y);
        this._offset.value.addScaledVector(this._localVelocity, dt);
    }

    private _followViewpoint(): void {
        const isOnLighthouse = ViewpointModel.isOnLighthouse;
        this._worldAnchor.value = isOnLighthouse ? 0 : 1;
        this._sprite.position.copy(this._center.value);
        this._sprite.rotation.y = isOnLighthouse ? ViewpointModel.heading : 0;
    }

    private _updateCount(): void {
        this._sprite.count = Math.round(RainThreeActor._MAX_COUNT * StormModel.rain);
        this._sprite.visible = this._sprite.count > 0;
    }

    public override update(dt: number): void {
        super.update(dt);
        this._updateCount();
        if (this._sprite.visible) this._updateVolume(dt);
    }

    public override dispose(): void {
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const rainFolder = folder.addFolder({ title: 'Rain', expanded: false });
        super.setupDebug(rainFolder);
        rainFolder.addBinding(this._sprite, 'count', { readonly: true });
        this._setupSeaDebug();
        this._setupLightningDebug();
    }

    private _setupSeaDebug(): void {
        const seaFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Rain');
        seaFolder.addBinding(this._color, 'value', { label: 'color', color: { type: 'float' } });
        seaFolder.addBinding(this._opacity, 'value', { label: 'opacity', min: 0, max: 1, step: 0.01 });
        seaFolder.addBinding(this._length, 'value', { label: 'length', min: 0.05, max: 2, step: 0.01 });
        seaFolder.addBinding(this._width, 'value', { label: 'width', min: 0.002, max: 0.1, step: 0.001 });
        seaFolder.addBinding(this._params, 'fallSpeed', { min: 1, max: 30, step: 0.5 });
        seaFolder.addBinding(this._params, 'windFactor', { min: 0, max: 5, step: 0.1 });
        seaFolder.addBinding(this._speedSpread, 'value', { label: 'speedSpread', min: 0, max: 0.9, step: 0.01 });
        seaFolder.addBinding(this._lanternStrength, 'value', {
            label: 'lanternStrength',
            min: 0,
            max: 5,
            step: 0.05,
        });
        seaFolder.addBinding(this._beamStrength, 'value', { label: 'beamStrength', min: 0, max: 5, step: 0.05 });
        seaFolder.addBinding(this._lighthouseAmbient, 'value', {
            label: 'lighthouseAmbient',
            min: 0,
            max: 2,
            step: 0.01,
        });
        seaFolder.addBinding(this._lighthouseBacklight, 'value', {
            label: 'lighthouseBacklight',
            min: 0,
            max: 10,
            step: 0.05,
        });
        const detailsFolder = seaFolder.addFolder({ title: 'Rain details', expanded: false });
        detailsFolder.addBinding(this._params, 'ahead', { min: 0, max: 30, step: 0.5 });
        detailsFolder.addBinding(this._lanternReach, 'value', { label: 'lanternReach', min: 0, max: 10, step: 0.1 });
        detailsFolder.addBinding(this._lighthouseSharpness, 'value', {
            label: 'lighthouseSharpness',
            min: 1,
            max: 100,
            step: 1,
        });
        detailsFolder.addBinding(this._lighthouseReach, 'value', {
            label: 'lighthouseReach',
            min: 10,
            max: 400,
            step: 5,
        });
        detailsFolder.addBinding(this._nearFadeStart, 'value', { label: 'nearFadeStart', min: 0, max: 5, step: 0.05 });
        detailsFolder.addBinding(this._nearFadeEnd, 'value', { label: 'nearFadeEnd', min: 0, max: 10, step: 0.05 });
        detailsFolder.addBinding(this._edgeFade, 'value', { label: 'edgeFade', min: 0.1, max: 16, step: 0.1 });
    }

    private _setupLightningDebug(): void {
        const lightningFolder = DebugManager.getSectionFolder(DebugSectionId.TYPHOON, 'Lightning');
        lightningFolder.addBinding(this._flashStrength, 'value', {
            label: 'flashStrength',
            min: 0,
            max: 5,
            step: 0.05,
        });
    }
}

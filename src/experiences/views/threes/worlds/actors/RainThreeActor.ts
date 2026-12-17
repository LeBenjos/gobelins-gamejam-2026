import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import ViewpointModel from '@/models/ViewpointModel';
import StormModel from '@/models/StormModel';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import RainRipplesThreeShader, { type RippleLayerUniforms } from '@/shaders/threes/RainRipplesThreeShader';
import type Waves from '@/tools/Waves';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { AdditiveBlending, Color, Sprite, Vector2, Vector3 } from 'three';
import {
    abs,
    atan,
    cameraPosition,
    cameraViewMatrix,
    ceil,
    cos,
    dot,
    float,
    floor,
    hash,
    instanceIndex,
    mod,
    positionView,
    positionWorld,
    sin,
    smoothstep,
    step,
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

interface RainLayer {
    ripples: RippleLayerUniforms;
    side: UniformNode<'float', number>;
    slots: UniformNode<'float', number>;
    material: SpriteNodeMaterial;
    sprite: Sprite;
}

interface RainDrop {
    position: Node<'vec3'>;
    isVisible: Node<'float'>;
    edgeFade: Node<'float'>;
}

export default class RainThreeActor extends ThreeActorBase {
    private static readonly _BOX_SIZE: number = 36;
    private static readonly _FALL_HEIGHT: number = 14;
    private static readonly _SEED_SPEED: number = 1299709;
    private static readonly _VIEW_ANCHOR: Vector2 = new Vector2();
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

    private readonly _waves: Waves;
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
    private readonly _center: UniformNode<'vec2', Vector2> = uniform(new Vector2());
    private readonly _anchor: UniformNode<'vec2', Vector2> = uniform(new Vector2());
    private readonly _yaw: UniformNode<'float', number> = uniform(0);
    private readonly _velocity: UniformNode<'vec3', Vector3> = uniform(new Vector3(0, -1, 0));
    private readonly _ripples: RainRipplesThreeShader;
    private readonly _layers: RainLayer[];

    constructor(
        waves: Waves,
        noisyFog: NoisyFogThreeShader,
        lampBeam: LampBeamThreeShader,
        lantern: LanternThreeShader
    ) {
        super();
        this._waves = waves;
        this._noisyFog = noisyFog;
        this._lampBeam = lampBeam;
        this._lantern = lantern;
        this._ripples = this._generateRipples();
        this._layers = this._generateLayers();
    }

    private _generateRipples(): RainRipplesThreeShader {
        const halfSize = RainThreeActor._BOX_SIZE / 2;
        return new RainRipplesThreeShader(this._waves.timeNode, {
            center: this._center,
            halfSize: vec2(halfSize, halfSize),
            edgeFade: this._edgeFade,
        });
    }

    private _generateLayers(): RainLayer[] {
        return this._ripples.layers.map((ripples) => this._generateLayer(ripples));
    }

    private _generateLayer(ripples: RippleLayerUniforms): RainLayer {
        const side = uniform(0);
        const slots = uniform(0);
        const material = this._generateMaterial(ripples, side, slots);
        const sprite = this._generateSprite(material);
        return { ripples, side, slots, material, sprite };
    }

    private _generateMaterial(
        layer: RippleLayerUniforms,
        side: Node<'float'>,
        slots: Node<'float'>
    ): SpriteNodeMaterial {
        const material = new SpriteNodeMaterial({
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            fog: false,
        });
        const drop = this._generateDropNode(layer, side, slots);
        material.positionNode = drop.position;
        material.scaleNode = vec2(this._width, this._length).mul(drop.isVisible);
        material.rotationNode = this._generateRotationNode();
        material.colorNode = this._generateColorNode();
        material.opacityNode = this._generateOpacityNode(varying(drop.edgeFade));
        return material;
    }

    private _generateDropNode(layer: RippleLayerUniforms, side: Node<'float'>, slots: Node<'float'>): RainDrop {
        const index = float(instanceIndex);
        const origin = floor(this._anchor.sub(RainThreeActor._BOX_SIZE / 2).div(layer.cellSize));
        const cellIndex = floor(index.div(slots));
        const cell = origin.add(vec2(mod(cellIndex, side), floor(cellIndex.div(side))));
        const cycle = this._ripples.getCycleNode(layer, cell);
        const nextCycle = ceil(cycle);
        const impactCycle = nextCycle.add(mod(mod(index, slots).sub(nextCycle), slots));
        const event = this._ripples.getEvent(layer, cell, impactCycle);
        const speedScale = float(1).add(
            hash(event.seed.add(RainThreeActor._SEED_SPEED)).mul(2).sub(1).mul(this._speedSpread)
        );
        const fall = this._velocity.mul(speedScale).mul(impactCycle.sub(cycle).mul(layer.period));
        const local = event.center.sub(this._anchor);
        const impactXZ = this._center.add(this._generateTurnNode(local));
        const surface = this._waves.getSurface(impactXZ).displacement;
        const impact = vec3(impactXZ.x.add(surface.x), surface.y, impactXZ.y.add(surface.z));
        return {
            position: impact.sub(fall),
            isVisible: step(fall.y.negate(), RainThreeActor._FALL_HEIGHT).mul(event.isActive),
            edgeFade: this._ripples.getFootprintNode(this._center.add(local)),
        };
    }

    private _generateTurnNode(local: Node<'vec2'>): Node<'vec2'> {
        const cosYaw = cos(this._yaw);
        const sinYaw = sin(this._yaw);
        return vec2(local.x.mul(cosYaw).add(local.y.mul(sinYaw)), local.y.mul(cosYaw).sub(local.x.mul(sinYaw)));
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

    private _generateOpacityNode(edgeFade: Node<'float'>): Node<'float'> {
        const across = float(1).sub(abs(uv().x.mul(2).sub(1)));
        const along = sin(uv().y.mul(Math.PI));
        const nearFade = smoothstep(this._nearFadeStart, this._nearFadeEnd, positionView.z.negate());
        return across.mul(along).mul(nearFade).mul(edgeFade).mul(this._opacity);
    }

    private _generateSprite(material: SpriteNodeMaterial): Sprite {
        const sprite = new Sprite(material);
        sprite.count = 0;
        sprite.frustumCulled = false;
        sprite.visible = false;
        this.add(sprite);
        return sprite;
    }

    private _updateVolume(): void {
        const { ahead, fallSpeed, windFactor } = this._params;
        this._center.value.set(
            ViewpointModel.x + Math.sin(ViewpointModel.heading) * ahead,
            ViewpointModel.z + Math.cos(ViewpointModel.heading) * ahead
        );
        this._velocity.value.set(StormModel.windX * windFactor, -fallSpeed, StormModel.windZ * windFactor);
        this._followViewpoint();
        const longestFall = RainThreeActor._FALL_HEIGHT / (fallSpeed * (1 - this._speedSpread.value));
        for (const layer of this._layers) this._updateLayer(layer, longestFall);
    }

    private _followViewpoint(): void {
        const isOnLighthouse = ViewpointModel.isOnLighthouse;
        this._yaw.value = isOnLighthouse ? ViewpointModel.heading : 0;
        this._anchor.value.copy(isOnLighthouse ? RainThreeActor._VIEW_ANCHOR : this._center.value);
    }

    private _updateLayer(layer: RainLayer, longestFall: number): void {
        const side = Math.ceil(RainThreeActor._BOX_SIZE / layer.ripples.cellSize.value) + 1;
        const slots = Math.ceil(longestFall / layer.ripples.period.value);
        layer.side.value = side;
        layer.slots.value = slots;
        layer.sprite.count = side * side * slots;
    }

    public override update(dt: number): void {
        super.update(dt);
        this._ripples.update();
        const isRaining = StormModel.rain > 0;
        for (const layer of this._layers) layer.sprite.visible = isRaining;
        if (isRaining) this._updateVolume();
    }

    public override dispose(): void {
        for (const layer of this._layers) layer.material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const rainFolder = folder.addFolder({ title: 'Rain', expanded: false });
        super.setupDebug(rainFolder);
        this._layers.forEach((layer, index) => {
            rainFolder.addBinding(layer.sprite, 'count', { label: `layer${index + 1}Drops`, readonly: true });
        });
        this._setupSeaDebug();
        this._ripples.setupDebug(rainFolder);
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

    public get ripples(): RainRipplesThreeShader {
        return this._ripples;
    }
}

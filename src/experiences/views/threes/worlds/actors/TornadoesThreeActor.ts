import { DebugSectionId } from '@/constants/DebugSectionId';
import { TornadoPhase } from '@/constants/TornadoPhase';
import DebugManager from '@/managers/DebugManager';
import StormModel from '@/models/StormModel';
import TornadoesModel from '@/models/TornadoesModel';
import type HornThreeShader from '@/shaders/threes/HornThreeShader';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { Color, CylinderGeometry, InstancedMesh, Sprite, Vector4 } from 'three';
import {
    cos,
    dot,
    float,
    fract,
    hash,
    instanceIndex,
    interleavedGradientNoise,
    mix,
    modelWorldMatrixInverse,
    normalView,
    output,
    positionGeometry,
    positionViewDirection,
    positionWorld,
    screenCoordinate,
    sin,
    step,
    smoothstep,
    uint,
    uniform,
    uniformArray,
    uv,
    varying,
    vec3,
    vec4,
} from 'three/tsl';
import {
    MeshBasicNodeMaterial,
    SpriteNodeMaterial,
    type Node,
    type NodeMaterial,
    type UniformArrayNode,
    type UniformNode,
} from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface FunnelLayer {
    width: UniformNode<'float', number>;
    opacity: UniformNode<'float', number>;
    spin: UniformNode<'float', number>;
    erosion: UniformNode<'float', number>;
    bump: UniformNode<'float', number>;
}

interface Look {
    beam: Node<'float'>;
    reveal: Node<'float'>;
    body: Node<'float'>;
    cloud: Node<'float'>;
}

interface FunnelLayerParams {
    width: number;
    opacity: number;
    spin: number;
    erosion: number;
    bump: number;
}

export default class TornadoesThreeActor extends ThreeActorBase {
    private static readonly _RADIAL_SEGMENTS: number = 48;
    private static readonly _HEIGHT_SEGMENTS: number = 64;
    private static readonly _SPRAY_PER_TORNADO: number = 48;
    private static readonly _MIN_SEEN: number = 0.01;
    private static readonly _TURN: number = Math.PI * 2;
    private static readonly _SEED_SPREAD: number = 53;
    private static readonly _RANDOMS_PER_PARTICLE: number = 4;
    private static readonly _SWAY_SECOND_RATE: number = 1.3;
    private static readonly _SWAY_SECOND_PHASE: number = 0.7;
    private static readonly _DETAIL_OFFSET: number = 17;
    private static readonly _DEFAULT_DETAIL_RATE: number = 2.3;
    private static readonly _DEFAULT_DETAIL_WEIGHT: number = 0.35;
    private static readonly _DEFAULT_EROSION_SOFTNESS: number = 0.25;
    private static readonly _DEFAULT_TEXTURE_LOW: number = 0.3;
    private static readonly _DEFAULT_TEXTURE_HIGH: number = 0.7;
    private static readonly _DEFAULT_THIN: number = 0.4;
    private static readonly _DEFAULT_SPRAY_FADE_IN: number = 0.15;
    private static readonly _DEFAULT_SPRAY_RADIUS_SPREAD: number = 0.5;
    private static readonly _DEFAULT_SPRAY_HEIGHT_SPREAD: number = 0.8;
    private static readonly _DEFAULT_PUFF_INNER: number = 0;
    private static readonly _DEFAULT_PUFF_OUTER: number = 0.5;
    private static readonly _DEFAULT_PUFF_NOISE_SCALE: number = 4;
    private static readonly _DEFAULT_PUFF_RAGGEDNESS: number = 1;
    private static readonly _DEFAULT_PUFF_CHURN: number = 1.5;
    private static readonly _DEFAULT_CORE: FunnelLayerParams = {
        width: 1,
        opacity: 0.85,
        spin: 1.8,
        erosion: 0.35,
        bump: 0.25,
    };
    private static readonly _DEFAULT_SHEATH: FunnelLayerParams = {
        width: 1.7,
        opacity: 0.5,
        spin: 0.9,
        erosion: 0.5,
        bump: 0.4,
    };
    private static readonly _DEFAULT_HEIGHT: number = 50;
    private static readonly _DEFAULT_BASE_RADIUS: number = 0.8;
    private static readonly _DEFAULT_TOP_RADIUS: number = 42;
    private static readonly _DEFAULT_FLARE_POWER: number = 2;
    private static readonly _DEFAULT_LEAN: number = 8;
    private static readonly _DEFAULT_SWAY_AMOUNT: number = 6;
    private static readonly _DEFAULT_SWAY_FREQUENCY: number = 0.06;
    private static readonly _DEFAULT_SWAY_SPEED: number = 0.4;
    private static readonly _DEFAULT_TWIST: number = 0.08;
    private static readonly _DEFAULT_RISE: number = 4;
    private static readonly _DEFAULT_NOISE_SCALE: number = 0.45;
    private static readonly _DEFAULT_BUMP_SCALE: number = 0.18;
    private static readonly _DEFAULT_EDGE_SOFTNESS: number = 0.9;
    private static readonly _DEFAULT_BASE_FADE: number = 0.6;
    private static readonly _DEFAULT_TOP_FADE: number = 0.5;
    private static readonly _DEFAULT_SPRAY_LIFETIME: number = 3;
    private static readonly _DEFAULT_SPRAY_START_RADIUS: number = 1.5;
    private static readonly _DEFAULT_SPRAY_END_RADIUS: number = 6;
    private static readonly _DEFAULT_SPRAY_HEIGHT: number = 6;
    private static readonly _DEFAULT_SPRAY_SWIRL: number = 3;
    private static readonly _DEFAULT_SPRAY_START_SIZE: number = 2;
    private static readonly _DEFAULT_SPRAY_END_SIZE: number = 6;
    private static readonly _DEFAULT_SPRAY_OPACITY: number = 0.8;
    private static readonly _DEFAULT_VISIBLE_LIGHT: number = 0.15;
    private static readonly _DEFAULT_GLOW_COLOR: number = 0xbfc8d4;
    private static readonly _DEFAULT_REVEAL_STRENGTH: number = 0.9;
    private static readonly _DEFAULT_AMBIENT_SEEN: number = 0.85;
    private static readonly _DEFAULT_AMBIENT_LIGHT: number = 0.6;
    private static readonly _DEFAULT_LIT_LIGHT: number = 0.6;

    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _lampBeam: LampBeamThreeShader;
    private readonly _horn: HornThreeShader;
    private readonly _time: UniformNode<'float', number> = uniform(0);
    private readonly _flash: UniformNode<'float', number> = uniform(0);
    private readonly _height = uniform(TornadoesThreeActor._DEFAULT_HEIGHT);
    private readonly _baseRadius = uniform(TornadoesThreeActor._DEFAULT_BASE_RADIUS);
    private readonly _topRadius = uniform(TornadoesThreeActor._DEFAULT_TOP_RADIUS);
    private readonly _flarePower = uniform(TornadoesThreeActor._DEFAULT_FLARE_POWER);
    private readonly _lean = uniform(TornadoesThreeActor._DEFAULT_LEAN);
    private readonly _swayAmount = uniform(TornadoesThreeActor._DEFAULT_SWAY_AMOUNT);
    private readonly _swayFrequency = uniform(TornadoesThreeActor._DEFAULT_SWAY_FREQUENCY);
    private readonly _swaySpeed = uniform(TornadoesThreeActor._DEFAULT_SWAY_SPEED);
    private readonly _twist = uniform(TornadoesThreeActor._DEFAULT_TWIST);
    private readonly _rise = uniform(TornadoesThreeActor._DEFAULT_RISE);
    private readonly _noiseScale = uniform(TornadoesThreeActor._DEFAULT_NOISE_SCALE);
    private readonly _bumpScale = uniform(TornadoesThreeActor._DEFAULT_BUMP_SCALE);
    private readonly _edgeSoftness = uniform(TornadoesThreeActor._DEFAULT_EDGE_SOFTNESS);
    private readonly _baseFade = uniform(TornadoesThreeActor._DEFAULT_BASE_FADE);
    private readonly _topFade = uniform(TornadoesThreeActor._DEFAULT_TOP_FADE);
    private readonly _sprayLifetime = uniform(TornadoesThreeActor._DEFAULT_SPRAY_LIFETIME);
    private readonly _sprayStartRadius = uniform(TornadoesThreeActor._DEFAULT_SPRAY_START_RADIUS);
    private readonly _sprayEndRadius = uniform(TornadoesThreeActor._DEFAULT_SPRAY_END_RADIUS);
    private readonly _sprayHeight = uniform(TornadoesThreeActor._DEFAULT_SPRAY_HEIGHT);
    private readonly _spraySwirl = uniform(TornadoesThreeActor._DEFAULT_SPRAY_SWIRL);
    private readonly _sprayStartSize = uniform(TornadoesThreeActor._DEFAULT_SPRAY_START_SIZE);
    private readonly _sprayEndSize = uniform(TornadoesThreeActor._DEFAULT_SPRAY_END_SIZE);
    private readonly _sprayOpacity = uniform(TornadoesThreeActor._DEFAULT_SPRAY_OPACITY);
    private readonly _visibleLight = uniform(TornadoesThreeActor._DEFAULT_VISIBLE_LIGHT);
    private readonly _glowColor: UniformNode<'color', Color> = uniform(
        new Color(TornadoesThreeActor._DEFAULT_GLOW_COLOR)
    );
    private readonly _revealStrength = uniform(TornadoesThreeActor._DEFAULT_REVEAL_STRENGTH);
    private readonly _ambientSeen = uniform(TornadoesThreeActor._DEFAULT_AMBIENT_SEEN);
    private readonly _ambientLight = uniform(TornadoesThreeActor._DEFAULT_AMBIENT_LIGHT);
    private readonly _litLight = uniform(TornadoesThreeActor._DEFAULT_LIT_LIGHT);
    private readonly _detailRate = uniform(TornadoesThreeActor._DEFAULT_DETAIL_RATE);
    private readonly _detailWeight = uniform(TornadoesThreeActor._DEFAULT_DETAIL_WEIGHT);
    private readonly _erosionSoftness = uniform(TornadoesThreeActor._DEFAULT_EROSION_SOFTNESS);
    private readonly _textureLow = uniform(TornadoesThreeActor._DEFAULT_TEXTURE_LOW);
    private readonly _textureHigh = uniform(TornadoesThreeActor._DEFAULT_TEXTURE_HIGH);
    private readonly _thin = uniform(TornadoesThreeActor._DEFAULT_THIN);
    private readonly _sprayFadeIn = uniform(TornadoesThreeActor._DEFAULT_SPRAY_FADE_IN);
    private readonly _sprayRadiusSpread = uniform(TornadoesThreeActor._DEFAULT_SPRAY_RADIUS_SPREAD);
    private readonly _sprayHeightSpread = uniform(TornadoesThreeActor._DEFAULT_SPRAY_HEIGHT_SPREAD);
    private readonly _puffInner = uniform(TornadoesThreeActor._DEFAULT_PUFF_INNER);
    private readonly _puffOuter = uniform(TornadoesThreeActor._DEFAULT_PUFF_OUTER);
    private readonly _puffNoiseScale = uniform(TornadoesThreeActor._DEFAULT_PUFF_NOISE_SCALE);
    private readonly _puffRaggedness = uniform(TornadoesThreeActor._DEFAULT_PUFF_RAGGEDNESS);
    private readonly _puffChurn = uniform(TornadoesThreeActor._DEFAULT_PUFF_CHURN);
    private readonly _coreLayer: FunnelLayer;
    private readonly _sheathLayer: FunnelLayer;
    private readonly _slots: Vector4[];
    private readonly _slotsNode: UniformArrayNode<'vec4'>;
    private readonly _funnelGeometry: CylinderGeometry;
    private readonly _coreMaterial: MeshBasicNodeMaterial;
    private readonly _sheathMaterial: MeshBasicNodeMaterial;
    private readonly _sprayMaterial: SpriteNodeMaterial;
    private readonly _core: InstancedMesh;
    private readonly _sheath: InstancedMesh;
    private readonly _spray: Sprite;

    constructor(noisyFog: NoisyFogThreeShader, lampBeam: LampBeamThreeShader, horn: HornThreeShader) {
        super();
        this._noisyFog = noisyFog;
        this._lampBeam = lampBeam;
        this._horn = horn;
        this._coreLayer = this._generateLayer(TornadoesThreeActor._DEFAULT_CORE);
        this._sheathLayer = this._generateLayer(TornadoesThreeActor._DEFAULT_SHEATH);
        this._slots = this._generateSlots();
        this._slotsNode = uniformArray<'vec4'>(this._slots, 'vec4');
        this._funnelGeometry = this._generateFunnelGeometry();
        this._coreMaterial = this._generateFunnelMaterial(this._coreLayer);
        this._sheathMaterial = this._generateFunnelMaterial(this._sheathLayer);
        this._sprayMaterial = this._generateSprayMaterial();
        this._core = this._generateFunnel(this._coreMaterial);
        this._sheath = this._generateFunnel(this._sheathMaterial);
        this._spray = this._generateSpray();
    }

    private _generateLayer(params: FunnelLayerParams): FunnelLayer {
        return {
            width: uniform(params.width),
            opacity: uniform(params.opacity),
            spin: uniform(params.spin),
            erosion: uniform(params.erosion),
            bump: uniform(params.bump),
        };
    }

    private _generateSlots(): Vector4[] {
        return TornadoesModel.tornadoes.map(() => new Vector4());
    }

    private _generateFunnelGeometry(): CylinderGeometry {
        const geometry = new CylinderGeometry(
            1,
            1,
            1,
            TornadoesThreeActor._RADIAL_SEGMENTS,
            TornadoesThreeActor._HEIGHT_SEGMENTS,
            true
        );
        geometry.translate(0, 0.5, 0);
        return geometry;
    }

    private _generateFunnelMaterial(layer: FunnelLayer): MeshBasicNodeMaterial {
        const material = new MeshBasicNodeMaterial();
        const slot = this._slotsNode.element(instanceIndex);
        const seed = slot.w;
        const progress = positionGeometry.y;
        const height = progress.mul(this._height);
        const radius = this._getRadiusNode(progress).mul(layer.width);
        const angle = this._time.mul(layer.spin).add(height.mul(this._twist));
        const cosine = cos(angle);
        const sine = sin(angle);
        const turned = vec3(
            positionGeometry.x.mul(cosine).sub(positionGeometry.z.mul(sine)),
            0,
            positionGeometry.x.mul(sine).add(positionGeometry.z.mul(cosine))
        );
        const flow = turned
            .mul(radius)
            .add(vec3(seed.mul(TornadoesThreeActor._SEED_SPREAD), height.sub(this._time.mul(this._rise)), 0));
        const bump = this._noisyFog.getNoiseNode(flow.mul(this._bumpScale)).sub(0.5).mul(layer.bump.mul(2)).add(1);
        const surface = vec3(
            positionGeometry.x.mul(radius).mul(bump),
            height,
            positionGeometry.z.mul(radius).mul(bump)
        );
        material.positionNode = surface.add(this._getAxisNode(progress, height, seed)).add(vec3(slot.x, 0, slot.y));
        const cloud = this._getCloudNode(varying(flow));
        const density = smoothstep(layer.erosion, layer.erosion.add(this._erosionSoftness), cloud);
        const facing = dot(normalView, positionViewDirection).abs();
        const edge = smoothstep(0, this._edgeSoftness, facing);
        const fades = smoothstep(0, this._baseFade, height).mul(
            float(1).sub(smoothstep(float(1).sub(this._topFade), 1, progress))
        );
        const presence = varying(slot.z);
        const body = density.mul(edge).mul(fades).mul(layer.opacity).mul(presence);
        this._applyLook(material, {
            beam: this._lampBeam.getLightNode(positionWorld),
            reveal: this._getRevealNode(positionWorld),
            body,
            cloud,
        });
        return material;
    }

    private _getRadiusNode(progress: Node<'float'>): Node<'float'> {
        return this._baseRadius.add(this._topRadius.sub(this._baseRadius).mul(progress.pow(this._flarePower)));
    }

    private _getAxisNode(progress: Node<'float'>, height: Node<'float'>, seed: Node<'float'>): Node<'vec3'> {
        const leanAngle = seed.mul(TornadoesThreeActor._TURN);
        const lean = vec3(cos(leanAngle), 0, sin(leanAngle)).mul(this._lean.mul(progress.mul(progress)));
        const wave = this._time.mul(this._swaySpeed).add(seed.mul(TornadoesThreeActor._SEED_SPREAD));
        const bend = height.mul(this._swayFrequency);
        const sway = vec3(
            sin(bend.add(wave)),
            0,
            cos(bend.mul(TornadoesThreeActor._SWAY_SECOND_RATE).add(wave.mul(TornadoesThreeActor._SWAY_SECOND_PHASE)))
        ).mul(this._swayAmount.mul(progress));
        return lean.add(sway);
    }

    private _getCloudNode(flow: Node<'vec3'>): Node<'float'> {
        const position = flow.mul(this._noiseScale);
        const coarse = this._noisyFog.getNoiseNode(position);
        const detail = this._noisyFog.getNoiseNode(
            position.mul(this._detailRate).add(TornadoesThreeActor._DETAIL_OFFSET)
        );
        return mix(coarse, detail, this._detailWeight);
    }

    private _generateSprayMaterial(): SpriteNodeMaterial {
        const material = new SpriteNodeMaterial();
        const perTornado = uint(TornadoesThreeActor._SPRAY_PER_TORNADO);
        const slot = this._slotsNode.element(instanceIndex.div(perTornado));
        const particle = instanceIndex.mod(perTornado);
        const seed = slot.w;
        const startPhase = this._getRandomNode(particle, seed, 0);
        const life = fract(this._time.div(this._sprayLifetime).add(startPhase));
        const angle = this._getRandomNode(particle, seed, 1)
            .mul(TornadoesThreeActor._TURN)
            .add(life.mul(this._spraySwirl));
        const radius = mix(this._sprayStartRadius, this._sprayEndRadius, life.sqrt()).mul(
            this._getRandomNode(particle, seed, 2).sub(0.5).mul(this._sprayRadiusSpread).add(1)
        );
        const climb = float(1).sub(float(1).sub(life).pow(2));
        const height = this._sprayHeight
            .mul(climb)
            .mul(this._getRandomNode(particle, seed, 3).sub(0.5).mul(this._sprayHeightSpread).add(1));
        const center = vec3(slot.x.add(cos(angle).mul(radius)), height, slot.y.add(sin(angle).mul(radius)));
        const presence = slot.z;
        const beam = this._lampBeam.getLightNode(center);
        const reveal = this._getRevealNode(center);
        material.positionNode = modelWorldMatrixInverse.mul(vec4(center, 1)).xyz;
        material.scaleNode = mix(this._sprayStartSize, this._sprayEndSize, life)
            .mul(presence)
            .mul(step(TornadoesThreeActor._MIN_SEEN, this._getSeenNode(beam, reveal)));
        const churn = this._noisyFog.getNoiseNode(
            vec3(
                uv().mul(this._puffNoiseScale),
                startPhase.mul(TornadoesThreeActor._SEED_SPREAD).add(life.mul(this._puffChurn))
            )
        );
        const ragged = churn.sub(0.5).mul(this._puffRaggedness);
        const puff = float(1).sub(smoothstep(this._puffInner, this._puffOuter, uv().distance(0.5).add(ragged)));
        const fade = smoothstep(0, this._sprayFadeIn, life).mul(float(1).sub(life));
        const body = puff.mul(varying(fade.mul(presence))).mul(this._sprayOpacity);
        this._applyLook(material, {
            beam: varying(beam),
            reveal: varying(reveal),
            body,
            cloud: churn,
        });
        return material;
    }

    private _getRandomNode(particle: Node<'uint'>, seed: Node<'float'>, index: number): Node<'float'> {
        const key = particle.mul(uint(TornadoesThreeActor._RANDOMS_PER_PARTICLE)).add(uint(index));
        return fract(hash(key).add(seed.mul(TornadoesThreeActor._SEED_SPREAD * (index + 1))));
    }

    private _getRevealNode(position: Node<'vec3'>): Node<'float'> {
        return this._horn.getRevealNode(position).min(1);
    }

    private _getSeenNode(beam: Node<'float'>, reveal: Node<'float'>): Node<'float'> {
        return smoothstep(0, this._visibleLight, beam).max(reveal).max(this._flash).max(this._ambientSeen);
    }

    private _applyLook(material: NodeMaterial, look: Look): void {
        const { beam, reveal, body, cloud } = look;
        const seen = this._getSeenNode(beam, reveal);
        const texture = smoothstep(this._textureLow, this._textureHigh, cloud);
        const thickness = mix(this._thin, 1, texture);
        const backlight = beam.max(this._flash).min(1);
        const brightness = this._ambientLight.add(backlight.mul(this._litLight)).add(reveal.mul(this._revealStrength));
        const glow = this._glowColor.mul(brightness.mul(thickness));
        material.colorNode = vec3(0);
        material.opacityNode = body.mul(seen);
        material.alphaTestNode = interleavedGradientNoise(screenCoordinate.xy);
        material.outputNode = vec4(output.rgb.add(glow), output.a);
    }

    private _generateFunnel(material: MeshBasicNodeMaterial): InstancedMesh {
        const mesh = new InstancedMesh(this._funnelGeometry, material, this._slots.length);
        mesh.count = 0;
        mesh.frustumCulled = false;
        this.add(mesh);
        return mesh;
    }

    private _generateSpray(): Sprite {
        const spray = new Sprite(this._sprayMaterial);
        spray.count = 0;
        spray.frustumCulled = false;
        this.add(spray);
        return spray;
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._setCount(0);
    }

    private _setCount(count: number): void {
        this._core.count = count;
        this._sheath.count = count;
        this._spray.count = count * TornadoesThreeActor._SPRAY_PER_TORNADO;
    }

    private _bindLayer(folder: FolderApi, layer: FunnelLayer, title: string): void {
        const layerFolder = folder.addFolder({ title, expanded: false });
        this._bindUniform(layerFolder, layer.width, 'width', 4);
        this._bindUniform(layerFolder, layer.opacity, 'opacity', 1);
        this._bindUniform(layerFolder, layer.spin, 'spin', 6);
        const detailsFolder = layerFolder.addFolder({ title: 'Details', expanded: false });
        this._bindUniform(detailsFolder, layer.erosion, 'erosion', 1);
        this._bindUniform(detailsFolder, layer.bump, 'bump', 1);
    }

    private _bindUniform(folder: FolderApi, node: UniformNode<'float', number>, label: string, max: number): void {
        folder.addBinding(node, 'value', { label, min: 0, max, step: max / 200 });
    }

    public override update(dt: number): void {
        super.update(dt);
        this._time.value += dt;
        this._flash.value = StormModel.flash;
        let count = 0;
        for (const tornado of TornadoesModel.tornadoes) {
            if (tornado.phase === TornadoPhase.IDLE) continue;
            this._slots[count]?.set(tornado.x, tornado.z, tornado.presence, tornado.seed);
            count++;
        }
        this._setCount(count);
    }

    public override dispose(): void {
        this._funnelGeometry.dispose();
        this._coreMaterial.dispose();
        this._sheathMaterial.dispose();
        this._sprayMaterial.dispose();
        this._core.dispose();
        this._sheath.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        super.setupDebug(folder);
        const tornadoesFolder = DebugManager.getSectionFolder(DebugSectionId.TYPHOON, 'Tornadoes');
        tornadoesFolder.addBinding(this._glowColor, 'value', { label: 'glowColor', color: { type: 'float' } });
        this._bindUniform(tornadoesFolder, this._height, 'height', 120);
        this._bindUniform(tornadoesFolder, this._baseRadius, 'baseRadius', 5);
        this._bindUniform(tornadoesFolder, this._topRadius, 'topRadius', 80);
        this._bindUniform(tornadoesFolder, this._lean, 'lean', 30);
        this._bindUniform(tornadoesFolder, this._visibleLight, 'visibleLight', 1);
        this._bindUniform(tornadoesFolder, this._ambientLight, 'ambientLight', 2);
        this._bindUniform(tornadoesFolder, this._litLight, 'litLight', 2);
        this._bindUniform(tornadoesFolder, this._sprayOpacity, 'sprayOpacity', 1);
        this._bindLayer(tornadoesFolder, this._coreLayer, 'Core');
        this._bindLayer(tornadoesFolder, this._sheathLayer, 'Sheath');
        this._setupSprayDebug(tornadoesFolder);
        this._setupTextureDebug(tornadoesFolder);
        this._setupDetailsDebug(tornadoesFolder);
    }

    private _setupSprayDebug(folder: FolderApi): void {
        const sprayFolder = folder.addFolder({ title: 'Spray', expanded: false });
        this._bindUniform(sprayFolder, this._sprayLifetime, 'sprayLifetime', 8);
        this._bindUniform(sprayFolder, this._sprayStartRadius, 'sprayStartRadius', 10);
        this._bindUniform(sprayFolder, this._sprayEndRadius, 'sprayEndRadius', 20);
        this._bindUniform(sprayFolder, this._sprayHeight, 'sprayHeight', 20);
        this._bindUniform(sprayFolder, this._spraySwirl, 'spraySwirl', 10);
        this._bindUniform(sprayFolder, this._sprayStartSize, 'sprayStartSize', 10);
        this._bindUniform(sprayFolder, this._sprayEndSize, 'sprayEndSize', 20);
        const sprayShapeFolder = folder.addFolder({ title: 'Spray Shape', expanded: false });
        this._bindUniform(sprayShapeFolder, this._sprayFadeIn, 'sprayFadeIn', 1);
        this._bindUniform(sprayShapeFolder, this._sprayRadiusSpread, 'sprayRadiusSpread', 2);
        this._bindUniform(sprayShapeFolder, this._sprayHeightSpread, 'sprayHeightSpread', 2);
        this._bindUniform(sprayShapeFolder, this._puffInner, 'puffInner', 1);
        this._bindUniform(sprayShapeFolder, this._puffOuter, 'puffOuter', 1);
        this._bindUniform(sprayShapeFolder, this._puffNoiseScale, 'puffNoiseScale', 20);
        this._bindUniform(sprayShapeFolder, this._puffRaggedness, 'puffRaggedness', 4);
        this._bindUniform(sprayShapeFolder, this._puffChurn, 'puffChurn', 10);
    }

    private _setupTextureDebug(folder: FolderApi): void {
        const textureFolder = folder.addFolder({ title: 'Texture', expanded: false });
        this._bindUniform(textureFolder, this._detailRate, 'detailRate', 6);
        this._bindUniform(textureFolder, this._detailWeight, 'detailWeight', 1);
        this._bindUniform(textureFolder, this._erosionSoftness, 'erosionSoftness', 1);
        this._bindUniform(textureFolder, this._textureLow, 'textureLow', 1);
        this._bindUniform(textureFolder, this._textureHigh, 'textureHigh', 1);
        this._bindUniform(textureFolder, this._thin, 'thin', 1);
    }

    private _setupDetailsDebug(folder: FolderApi): void {
        const detailsFolder = folder.addFolder({ title: 'Details', expanded: false });
        this._bindUniform(detailsFolder, this._flarePower, 'flarePower', 10);
        this._bindUniform(detailsFolder, this._swayAmount, 'swayAmount', 15);
        this._bindUniform(detailsFolder, this._swayFrequency, 'swayFrequency', 0.3);
        this._bindUniform(detailsFolder, this._swaySpeed, 'swaySpeed', 3);
        this._bindUniform(detailsFolder, this._twist, 'twist', 0.5);
        this._bindUniform(detailsFolder, this._rise, 'rise', 15);
        this._bindUniform(detailsFolder, this._noiseScale, 'noiseScale', 2);
        this._bindUniform(detailsFolder, this._bumpScale, 'bumpScale', 1);
        this._bindUniform(detailsFolder, this._edgeSoftness, 'edgeSoftness', 1);
        this._bindUniform(detailsFolder, this._baseFade, 'baseFade', 10);
        this._bindUniform(detailsFolder, this._topFade, 'topFade', 1);
        this._bindUniform(detailsFolder, this._revealStrength, 'revealStrength', 5);
        this._bindUniform(detailsFolder, this._ambientSeen, 'ambientSeen', 1);
    }
}

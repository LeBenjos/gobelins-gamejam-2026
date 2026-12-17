import { TornadoPhase } from '@/constants/TornadoPhase';
import StormModel from '@/models/StormModel';
import TornadoesModel, { type Tornado } from '@/models/TornadoesModel';
import type HornThreeShader from '@/shaders/threes/HornThreeShader';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { Color, CylinderGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4 } from 'three';
import {
    cos,
    dot,
    float,
    instancedBufferAttribute,
    interleavedGradientNoise,
    mix,
    normalView,
    output,
    positionGeometry,
    positionLocal,
    positionViewDirection,
    positionWorld,
    screenCoordinate,
    sin,
    smoothstep,
    uniform,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export default class TornadoesThreeActor extends ThreeActorBase {
    private static readonly _RADIAL_SEGMENTS: number = 32;
    private static readonly _HEIGHT_SEGMENTS: number = 32;
    private static readonly _SEED_SPREAD: number = 53;
    private static readonly _SWAY_SECOND_RATE: number = 1.3;
    private static readonly _SWAY_SECOND_PHASE: number = 0.7;
    private static readonly _DETAIL_SCALE: number = 2.3;
    private static readonly _DETAIL_WEIGHT: number = 0.35;
    private static readonly _DEFAULT_HEIGHT: number = 60;
    private static readonly _DEFAULT_BASE_RADIUS: number = 1.2;
    private static readonly _DEFAULT_TOP_RADIUS: number = 14;
    private static readonly _DEFAULT_WIDEN_POWER: number = 1.2;
    private static readonly _DEFAULT_FLARE: number = 2.5;
    private static readonly _DEFAULT_FLARE_HEIGHT: number = 3;
    private static readonly _DEFAULT_SWAY_AMOUNT: number = 4;
    private static readonly _DEFAULT_SWAY_FREQUENCY: number = 0.08;
    private static readonly _DEFAULT_SWAY_SPEED: number = 0.4;
    private static readonly _DEFAULT_SPIN: number = 2.5;
    private static readonly _DEFAULT_TWIST: number = 0.08;
    private static readonly _DEFAULT_RISE_SPEED: number = 3;
    private static readonly _DEFAULT_STREAK_SCALE: number = 6;
    private static readonly _DEFAULT_STREAK_LENGTH: number = 0.05;
    private static readonly _DEFAULT_DENSITY: number = 0.3;
    private static readonly _DEFAULT_SOFTNESS: number = 0.2;
    private static readonly _DEFAULT_EDGE_EROSION: number = 0.5;
    private static readonly _DEFAULT_TOP_FADE: number = 0.35;
    private static readonly _DEFAULT_BASE_FADE: number = 1.5;
    private static readonly _DEFAULT_SPRAY_COLOR: number = 0x9aa2ab;
    private static readonly _DEFAULT_LIT_STRENGTH: number = 1.2;
    private static readonly _DEFAULT_VISIBLE_LIGHT: number = 0.15;
    private static readonly _DEFAULT_GLOW_COLOR: number = 0xbfc8d4;
    private static readonly _DEFAULT_REVEAL_STRENGTH: number = 1;
    private static readonly _DEFAULT_FLASH_DARKNESS: number = 0.85;

    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _lampBeam: LampBeamThreeShader;
    private readonly _horn: HornThreeShader;
    private readonly _time: UniformNode<'float', number> = uniform(0);
    private readonly _flash: UniformNode<'float', number> = uniform(0);
    private readonly _height = uniform(TornadoesThreeActor._DEFAULT_HEIGHT);
    private readonly _baseRadius = uniform(TornadoesThreeActor._DEFAULT_BASE_RADIUS);
    private readonly _topRadius = uniform(TornadoesThreeActor._DEFAULT_TOP_RADIUS);
    private readonly _widenPower = uniform(TornadoesThreeActor._DEFAULT_WIDEN_POWER);
    private readonly _flare = uniform(TornadoesThreeActor._DEFAULT_FLARE);
    private readonly _flareHeight = uniform(TornadoesThreeActor._DEFAULT_FLARE_HEIGHT);
    private readonly _swayAmount = uniform(TornadoesThreeActor._DEFAULT_SWAY_AMOUNT);
    private readonly _swayFrequency = uniform(TornadoesThreeActor._DEFAULT_SWAY_FREQUENCY);
    private readonly _swaySpeed = uniform(TornadoesThreeActor._DEFAULT_SWAY_SPEED);
    private readonly _spin = uniform(TornadoesThreeActor._DEFAULT_SPIN);
    private readonly _twist = uniform(TornadoesThreeActor._DEFAULT_TWIST);
    private readonly _riseSpeed = uniform(TornadoesThreeActor._DEFAULT_RISE_SPEED);
    private readonly _streakScale = uniform(TornadoesThreeActor._DEFAULT_STREAK_SCALE);
    private readonly _streakLength = uniform(TornadoesThreeActor._DEFAULT_STREAK_LENGTH);
    private readonly _density = uniform(TornadoesThreeActor._DEFAULT_DENSITY);
    private readonly _softness = uniform(TornadoesThreeActor._DEFAULT_SOFTNESS);
    private readonly _edgeErosion = uniform(TornadoesThreeActor._DEFAULT_EDGE_EROSION);
    private readonly _topFade = uniform(TornadoesThreeActor._DEFAULT_TOP_FADE);
    private readonly _baseFade = uniform(TornadoesThreeActor._DEFAULT_BASE_FADE);
    private readonly _sprayColor: UniformNode<'color', Color> = uniform(
        new Color(TornadoesThreeActor._DEFAULT_SPRAY_COLOR)
    );
    private readonly _litStrength = uniform(TornadoesThreeActor._DEFAULT_LIT_STRENGTH);
    private readonly _visibleLight = uniform(TornadoesThreeActor._DEFAULT_VISIBLE_LIGHT);
    private readonly _glowColor: UniformNode<'color', Color> = uniform(
        new Color(TornadoesThreeActor._DEFAULT_GLOW_COLOR)
    );
    private readonly _revealStrength = uniform(TornadoesThreeActor._DEFAULT_REVEAL_STRENGTH);
    private readonly _flashDarkness = uniform(TornadoesThreeActor._DEFAULT_FLASH_DARKNESS);
    private readonly _presences: InstancedBufferAttribute;
    private readonly _seeds: InstancedBufferAttribute;
    private readonly _geometry: CylinderGeometry;
    private readonly _material: MeshBasicNodeMaterial;
    private readonly _mesh: InstancedMesh;
    private readonly _matrix = new Matrix4();

    constructor(noisyFog: NoisyFogThreeShader, lampBeam: LampBeamThreeShader, horn: HornThreeShader) {
        super();
        this._noisyFog = noisyFog;
        this._lampBeam = lampBeam;
        this._horn = horn;
        this._presences = this._generateAttribute();
        this._seeds = this._generateAttribute();
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private _generateAttribute(): InstancedBufferAttribute {
        return new InstancedBufferAttribute(new Float32Array(TornadoesModel.tornadoes.length), 1);
    }

    private _generateGeometry(): CylinderGeometry {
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

    private _generateMaterial(): MeshBasicNodeMaterial {
        const material = new MeshBasicNodeMaterial();
        const presence = instancedBufferAttribute<'float'>(this._presences, 'float');
        const seedOffset = instancedBufferAttribute<'float'>(this._seeds, 'float').mul(
            TornadoesThreeActor._SEED_SPREAD
        );
        const grazing = float(1).sub(dot(normalView, positionViewDirection).abs());
        const beam = this._lampBeam.getLightNode(positionWorld);
        const reveal = this._horn.getRevealNode(positionWorld).min(1);
        const seen = smoothstep(0, this._visibleLight, beam).max(reveal).max(this._flash);
        const glow = this._glowColor.mul(reveal.mul(grazing.add(1)).mul(this._revealStrength));
        material.positionNode = this._generatePositionNode(seedOffset);
        material.colorNode = this._sprayColor.mul(beam.mul(this._litStrength));
        material.opacityNode = this._generateStreaksNode(seedOffset, grazing).mul(presence).mul(seen);
        material.alphaTestNode = interleavedGradientNoise(screenCoordinate.xy);
        material.outputNode = vec4(
            output.rgb.mul(float(1).sub(this._flash.mul(this._flashDarkness))).add(glow),
            output.a
        );
        return material;
    }

    private _generatePositionNode(seedOffset: Node<'float'>): Node<'vec3'> {
        const progress = positionGeometry.y;
        const height = progress.mul(this._height);
        const flare = float(1)
            .sub(smoothstep(0, this._flareHeight, height))
            .mul(this._flare);
        const radius = mix(this._baseRadius, this._topRadius, progress.pow(this._widenPower)).add(flare);
        const wave = this._time.mul(this._swaySpeed).add(seedOffset);
        const bend = height.mul(this._swayFrequency);
        const sway = vec3(
            sin(bend.add(wave)),
            0,
            cos(bend.mul(TornadoesThreeActor._SWAY_SECOND_RATE).add(wave.mul(TornadoesThreeActor._SWAY_SECOND_PHASE)))
        ).mul(this._swayAmount.mul(progress.mul(progress)));
        const shaped = vec3(positionGeometry.x.mul(radius), height, positionGeometry.z.mul(radius)).add(sway);
        return positionLocal.sub(positionGeometry).add(shaped);
    }

    private _generateStreaksNode(seedOffset: Node<'float'>, grazing: Node<'float'>): Node<'float'> {
        const progress = positionGeometry.y;
        const height = progress.mul(this._height);
        const angle = this._time.mul(this._spin).add(height.mul(this._twist));
        const cosine = cos(angle);
        const sine = sin(angle);
        const around = vec3(
            positionGeometry.x.mul(cosine).sub(positionGeometry.z.mul(sine)),
            0,
            positionGeometry.x.mul(sine).add(positionGeometry.z.mul(cosine))
        ).mul(this._streakScale);
        const along = height.sub(this._time.mul(this._riseSpeed)).mul(this._streakLength);
        const coarse = this._noisyFog.getNoiseNode(around.add(vec3(seedOffset, along, 0)));
        const detail = this._noisyFog.getNoiseNode(
            around.add(vec3(0, along, seedOffset)).mul(TornadoesThreeActor._DETAIL_SCALE)
        );
        const noise = mix(coarse, detail, TornadoesThreeActor._DETAIL_WEIGHT);
        const erosion = grazing.mul(this._edgeErosion).add(this._density);
        const streaks = smoothstep(erosion, erosion.add(this._softness), noise);
        const top = float(1).sub(smoothstep(float(1).sub(this._topFade), 1, progress));
        const base = smoothstep(0, this._baseFade, height);
        return streaks.mul(top).mul(base);
    }

    private _generateMesh(): InstancedMesh {
        const mesh = new InstancedMesh(this._geometry, this._material, TornadoesModel.tornadoes.length);
        mesh.count = 0;
        mesh.frustumCulled = false;
        this.add(mesh);
        return mesh;
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._mesh.count = 0;
    }

    private _writeInstance(index: number, tornado: Readonly<Tornado>): void {
        this._matrix.makeTranslation(tornado.x, 0, tornado.z);
        this._mesh.setMatrixAt(index, this._matrix);
        this._presences.setX(index, tornado.presence);
        this._seeds.setX(index, tornado.seed);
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
            if (tornado.phase !== TornadoPhase.IDLE) this._writeInstance(count++, tornado);
        }
        this._mesh.count = count;
        if (count === 0) return;
        this._mesh.instanceMatrix.needsUpdate = true;
        this._presences.needsUpdate = true;
        this._seeds.needsUpdate = true;
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        this._mesh.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const tornadoesFolder = folder.addFolder({ title: 'Tornadoes', expanded: false });
        super.setupDebug(tornadoesFolder);
        this._bindUniform(tornadoesFolder, this._height, 'height', 120);
        this._bindUniform(tornadoesFolder, this._baseRadius, 'baseRadius', 10);
        this._bindUniform(tornadoesFolder, this._topRadius, 'topRadius', 40);
        this._bindUniform(tornadoesFolder, this._widenPower, 'widenPower', 5);
        this._bindUniform(tornadoesFolder, this._flare, 'flare', 10);
        this._bindUniform(tornadoesFolder, this._flareHeight, 'flareHeight', 15);
        this._bindUniform(tornadoesFolder, this._swayAmount, 'swayAmount', 20);
        this._bindUniform(tornadoesFolder, this._swayFrequency, 'swayFrequency', 0.5);
        this._bindUniform(tornadoesFolder, this._swaySpeed, 'swaySpeed', 3);
        this._bindUniform(tornadoesFolder, this._spin, 'spin', 10);
        this._bindUniform(tornadoesFolder, this._twist, 'twist', 1);
        this._bindUniform(tornadoesFolder, this._riseSpeed, 'riseSpeed', 20);
        this._bindUniform(tornadoesFolder, this._streakScale, 'streakScale', 10);
        this._bindUniform(tornadoesFolder, this._streakLength, 'streakLength', 1);
        this._bindUniform(tornadoesFolder, this._density, 'density', 1);
        this._bindUniform(tornadoesFolder, this._softness, 'softness', 1);
        this._bindUniform(tornadoesFolder, this._edgeErosion, 'edgeErosion', 2);
        this._bindUniform(tornadoesFolder, this._topFade, 'topFade', 1);
        this._bindUniform(tornadoesFolder, this._baseFade, 'baseFade', 10);
        tornadoesFolder.addBinding(this._sprayColor, 'value', { label: 'sprayColor', color: { type: 'float' } });
        this._bindUniform(tornadoesFolder, this._litStrength, 'litStrength', 5);
        this._bindUniform(tornadoesFolder, this._visibleLight, 'visibleLight', 1);
        tornadoesFolder.addBinding(this._glowColor, 'value', { label: 'glowColor', color: { type: 'float' } });
        this._bindUniform(tornadoesFolder, this._revealStrength, 'revealStrength', 5);
        this._bindUniform(tornadoesFolder, this._flashDarkness, 'flashDarkness', 1);
    }
}

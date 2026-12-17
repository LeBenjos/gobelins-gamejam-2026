import { AssetId } from '@/constants/AssetId';
import { DebugSectionId } from '@/constants/DebugSectionId';
import { GhostPhase } from '@/constants/GhostPhase';
import { Object3DId } from '@/constants/Object3DId';
import DebugManager from '@/managers/DebugManager';
import ThreeAssetManager from '@/managers/threes/ThreeAssetManager';
import SmokeThreeMaterial, { type SmokeThreeMaterialParameters } from '@/materials/threes/smokes/SmokeThreeMaterial';
import GhostsModel, { type Ghost } from '@/models/GhostsModel';
import type HornThreeShader from '@/shaders/threes/HornThreeShader';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import {
    Color,
    Euler,
    InstancedBufferAttribute,
    InstancedMesh,
    MathUtils,
    Matrix4,
    Mesh,
    Quaternion,
    Sprite,
    Vector3,
    type BufferGeometry,
    type Object3D,
} from 'three';
import {
    dot,
    float,
    instancedBufferAttribute,
    interleavedGradientNoise,
    mix,
    normalView,
    output,
    positionLocal,
    positionViewDirection,
    positionWorld,
    screenCoordinate,
    sin,
    smoothstep,
    step,
    uniform,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface GhostsParams {
    scale: number;
    hoverHeight: number;
    bobHeight: number;
    bobSpeed: number;
    rollAngle: number;
    smokeRate: number;
    smokeBurnRate: number;
    smokeHalfLength: number;
    smokeHalfWidth: number;
    smokeMinHeight: number;
    smokeMaxHeight: number;
    smokeVelocityShare: number;
    smokeSpread: number;
    smokeMinSize: number;
    smokeMaxSize: number;
}

export default class GhostsThreeActor extends ThreeActorBase {
    private static readonly _SEED_SPREAD: number = 37;
    private static readonly _TURN: number = Math.PI * 2;
    private static readonly _MIN_EXPOSURE: number = 0.001;
    private static readonly _SWAY_SECOND_RATE: number = 1.3;
    private static readonly _DEFAULT_PARAMS: GhostsParams = {
        scale: 1.2,
        hoverHeight: 0.2,
        bobHeight: 0.3,
        bobSpeed: 0.8,
        rollAngle: 4,
        smokeRate: 16,
        smokeBurnRate: 2,
        smokeHalfLength: 1.3,
        smokeHalfWidth: 0.45,
        smokeMinHeight: 0.4,
        smokeMaxHeight: 1.4,
        smokeVelocityShare: 0.25,
        smokeSpread: 0.4,
        smokeMinSize: 0.6,
        smokeMaxSize: 1.3,
    };
    private static readonly _SMOKE_COUNT: number = 1024;
    private static readonly _DEFAULT_SMOKE_PARAMETERS: SmokeThreeMaterialParameters = {
        opacity: 0.7,
        lifetime: 2.5,
        drag: 1.5,
        rise: 0.5,
        growth: 1.5,
        darkness: 0,
        noiseScale: 1.5,
        noiseSpeed: 0.6,
        raggedness: 0.4,
    };
    private static readonly _DEFAULT_GLOW_COLOR: number = 0xbfc8d4;
    private static readonly _DEFAULT_BODY_COLOR: number = 0x9aa2ab;
    private static readonly _DEFAULT_LIT_STRENGTH: number = 1;
    private static readonly _DEFAULT_RIM_WEIGHT: number = 0.5;
    private static readonly _DEFAULT_VISIBLE_LIGHT: number = 0.15;
    private static readonly _DEFAULT_TATTER_SCALE: number = 3;
    private static readonly _DEFAULT_RISE_SPEED: number = 0.8;
    private static readonly _DEFAULT_EDGE_TATTER: number = 0.6;
    private static readonly _DEFAULT_TOP_TATTER: number = 0.25;
    private static readonly _DEFAULT_TATTER_SOFTNESS: number = 0.06;
    private static readonly _DEFAULT_SWAY_AMOUNT: number = 0.08;
    private static readonly _DEFAULT_SWAY_FREQUENCY: number = 3;
    private static readonly _DEFAULT_SWAY_SPEED: number = 1.5;
    private static readonly _DEFAULT_EXPOSED_SWAY: number = 2;
    private static readonly _DEFAULT_TRAIL: number = 0.15;
    private static readonly _DEFAULT_DISSOLVE_SCALE: number = 3.5;
    private static readonly _DEFAULT_BURN_WIDTH: number = 0.08;
    private static readonly _DEFAULT_BURN_STRENGTH: number = 1.5;
    private static readonly _DEFAULT_REVEAL_STRENGTH: number = 1;
    private static readonly _DEFAULT_WATERLINE_HEIGHT: number = 0.3;

    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _lampBeam: LampBeamThreeShader;
    private readonly _horn: HornThreeShader;
    private readonly _params: GhostsParams = { ...GhostsThreeActor._DEFAULT_PARAMS };
    private readonly _time: UniformNode<'float', number> = uniform(0);
    private readonly _glowColor: UniformNode<'color', Color> = uniform(new Color(GhostsThreeActor._DEFAULT_GLOW_COLOR));
    private readonly _bodyColor: UniformNode<'color', Color> = uniform(new Color(GhostsThreeActor._DEFAULT_BODY_COLOR));
    private readonly _litStrength = uniform(GhostsThreeActor._DEFAULT_LIT_STRENGTH);
    private readonly _rimWeight = uniform(GhostsThreeActor._DEFAULT_RIM_WEIGHT);
    private readonly _visibleLight = uniform(GhostsThreeActor._DEFAULT_VISIBLE_LIGHT);
    private readonly _tatterScale = uniform(GhostsThreeActor._DEFAULT_TATTER_SCALE);
    private readonly _riseSpeed = uniform(GhostsThreeActor._DEFAULT_RISE_SPEED);
    private readonly _edgeTatter = uniform(GhostsThreeActor._DEFAULT_EDGE_TATTER);
    private readonly _topTatter = uniform(GhostsThreeActor._DEFAULT_TOP_TATTER);
    private readonly _tatterSoftness = uniform(GhostsThreeActor._DEFAULT_TATTER_SOFTNESS);
    private readonly _swayAmount = uniform(GhostsThreeActor._DEFAULT_SWAY_AMOUNT);
    private readonly _swayFrequency = uniform(GhostsThreeActor._DEFAULT_SWAY_FREQUENCY);
    private readonly _swaySpeed = uniform(GhostsThreeActor._DEFAULT_SWAY_SPEED);
    private readonly _exposedSway = uniform(GhostsThreeActor._DEFAULT_EXPOSED_SWAY);
    private readonly _trail = uniform(GhostsThreeActor._DEFAULT_TRAIL);
    private readonly _dissolveScale = uniform(GhostsThreeActor._DEFAULT_DISSOLVE_SCALE);
    private readonly _burnWidth = uniform(GhostsThreeActor._DEFAULT_BURN_WIDTH);
    private readonly _burnStrength = uniform(GhostsThreeActor._DEFAULT_BURN_STRENGTH);
    private readonly _revealStrength = uniform(GhostsThreeActor._DEFAULT_REVEAL_STRENGTH);
    private readonly _waterlineHeight = uniform(GhostsThreeActor._DEFAULT_WATERLINE_HEIGHT);
    private readonly _presences: InstancedBufferAttribute;
    private readonly _exposures: InstancedBufferAttribute;
    private readonly _seeds: InstancedBufferAttribute;
    private readonly _material: MeshBasicNodeMaterial;
    private readonly _mesh: InstancedMesh;
    private readonly _smokeMaterial: SmokeThreeMaterial;
    private readonly _smoke: Sprite;
    private readonly _smokePending: number[] = new Array<number>(GhostsModel.ghosts.length).fill(0);
    private readonly _origin = new Vector3();
    private readonly _velocity = new Vector3();
    private readonly _position = new Vector3();
    private readonly _rotation = new Euler();
    private readonly _quaternion = new Quaternion();
    private readonly _scale = new Vector3();
    private readonly _matrix = new Matrix4();

    constructor(noisyFog: NoisyFogThreeShader, lampBeam: LampBeamThreeShader, horn: HornThreeShader) {
        super();
        this._noisyFog = noisyFog;
        this._lampBeam = lampBeam;
        this._horn = horn;
        this._presences = this._generateAttribute();
        this._exposures = this._generateAttribute();
        this._seeds = this._generateAttribute();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
        this._smokeMaterial = this._generateSmokeMaterial();
        this._smoke = this._generateSmoke();
    }

    private _generateAttribute(): InstancedBufferAttribute {
        return new InstancedBufferAttribute(new Float32Array(GhostsModel.ghosts.length), 1);
    }

    private _generateMaterial(): MeshBasicNodeMaterial {
        const material = new MeshBasicNodeMaterial();
        const presence = instancedBufferAttribute<'float'>(this._presences, 'float');
        const exposure = instancedBufferAttribute<'float'>(this._exposures, 'float');
        const seedOffset = instancedBufferAttribute<'float'>(this._seeds, 'float').mul(GhostsThreeActor._SEED_SPREAD);
        const grazing = float(1).sub(dot(normalView, positionViewDirection).abs());
        const threshold = exposure.mul(this._burnWidth.add(1)).sub(this._burnWidth);
        const dissolveNoise = this._noisyFog.getNoiseNode(positionLocal.mul(this._dissolveScale).add(seedOffset));
        const alive = smoothstep(threshold, threshold.add(this._burnWidth), dissolveNoise);
        const burn = alive
            .mul(
                float(1).sub(
                    smoothstep(threshold.add(this._burnWidth), threshold.add(this._burnWidth.mul(3)), dissolveNoise)
                )
            )
            .mul(step(GhostsThreeActor._MIN_EXPOSURE, exposure));
        const waterline = smoothstep(0, this._waterlineHeight, positionWorld.y);
        const beam = this._lampBeam.getLightNode(positionWorld);
        const reveal = this._horn.getRevealNode(positionWorld).min(1);
        const seen = smoothstep(0, this._visibleLight, beam).max(reveal);
        const glow = this._glowColor
            .mul(burn.mul(this._burnStrength))
            .add(this._glowColor.mul(reveal.mul(grazing).mul(this._revealStrength)));
        material.positionNode = this._generatePositionNode(seedOffset, exposure);
        material.colorNode = this._bodyColor.mul(
            beam.mul(this._litStrength).mul(mix(float(1).sub(this._rimWeight), float(1), grazing))
        );
        material.opacityNode = this._generateTattersNode(grazing, seedOffset)
            .mul(alive)
            .mul(presence)
            .mul(waterline)
            .mul(seen);
        material.alphaTestNode = interleavedGradientNoise(screenCoordinate.xy);
        material.outputNode = vec4(output.rgb.add(glow), output.a);
        return material;
    }

    private _generatePositionNode(seedOffset: Node<'float'>, exposure: Node<'float'>): Node<'vec3'> {
        const wave = this._time.mul(this._swaySpeed).add(seedOffset);
        const height = positionLocal.y.max(0);
        const sway = vec3(
            sin(positionLocal.y.mul(this._swayFrequency).add(wave)),
            0,
            sin(positionLocal.x.mul(this._swayFrequency).add(wave.mul(GhostsThreeActor._SWAY_SECOND_RATE)))
        ).mul(this._swayAmount.mul(height.add(1)).mul(exposure.mul(this._exposedSway).add(1)));
        const trail = vec3(0, 0, height.mul(height).mul(this._trail).negate());
        return positionLocal.add(sway).add(trail);
    }

    private _generateTattersNode(grazing: Node<'float'>, seedOffset: Node<'float'>): Node<'float'> {
        const rise = vec3(seedOffset, this._time.mul(this._riseSpeed).negate(), 0);
        const noise = this._noisyFog.getNoiseNode(positionLocal.mul(this._tatterScale).add(rise));
        const erosion = grazing.mul(this._edgeTatter).add(positionLocal.y.max(0).mul(this._topTatter));
        return smoothstep(erosion, erosion.add(this._tatterSoftness), noise);
    }

    private _generateMesh(): InstancedMesh {
        const mesh = new InstancedMesh(this._getGeometry(), this._material, GhostsModel.ghosts.length);
        mesh.count = 0;
        mesh.frustumCulled = false;
        this.add(mesh);
        return mesh;
    }

    private _getGeometry(): BufferGeometry {
        const hull = ThreeAssetManager.getGltf(AssetId.THREE_GLTF_BOAT).scene.getObjectByName(Object3DId.BOAT_BROKEN);
        if (!GhostsThreeActor._IsMesh(hull)) {
            throw new Error(`[GhostsThreeActor]: no '${Object3DId.BOAT_BROKEN}' mesh in the boat glTF`);
        }
        return hull.geometry;
    }

    private static _IsMesh(object: Object3D | undefined): object is Mesh {
        return object instanceof Mesh;
    }

    private _generateSmokeMaterial(): SmokeThreeMaterial {
        return new SmokeThreeMaterial(
            GhostsThreeActor._SMOKE_COUNT,
            GhostsThreeActor._DEFAULT_SMOKE_PARAMETERS,
            this._noisyFog
        );
    }

    private _generateSmoke(): Sprite {
        const smoke = new Sprite(this._smokeMaterial);
        smoke.count = 0;
        smoke.frustumCulled = false;
        this.add(smoke);
        return smoke;
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._mesh.count = 0;
        this._smokeMaterial.clear();
        this._smokePending.fill(0);
        this._smoke.count = 0;
    }

    private _writeInstance(index: number, ghost: Readonly<Ghost>): void {
        const { scale, hoverHeight, bobHeight, bobSpeed, rollAngle } = this._params;
        const phase = this._time.value * bobSpeed + ghost.seed * GhostsThreeActor._TURN;
        this._position.set(ghost.x, hoverHeight + Math.sin(phase) * bobHeight, ghost.z);
        this._rotation.set(0, ghost.heading, Math.sin(phase) * rollAngle * MathUtils.DEG2RAD);
        this._quaternion.setFromEuler(this._rotation);
        this._scale.setScalar(scale);
        this._matrix.compose(this._position, this._quaternion, this._scale);
        this._mesh.setMatrixAt(index, this._matrix);
        this._presences.setX(index, ghost.presence);
        this._exposures.setX(index, ghost.exposure);
        this._seeds.setX(index, ghost.seed);
    }

    private _emitSmoke(index: number, ghost: Readonly<Ghost>, dt: number): void {
        const { smokeRate, smokeBurnRate } = this._params;
        let pending = this._smokePending[index] ?? 0;
        pending += smokeRate * ghost.presence * (1 + ghost.exposure * smokeBurnRate) * dt;
        while (pending >= 1) {
            pending -= 1;
            this._emitPuff(ghost);
        }
        this._smokePending[index] = pending;
    }

    private _emitPuff(ghost: Readonly<Ghost>): void {
        const { smokeHalfLength, smokeHalfWidth, smokeMinHeight, smokeMaxHeight } = this._params;
        const { smokeVelocityShare, smokeSpread, smokeMinSize, smokeMaxSize } = this._params;
        const forwardX = Math.sin(ghost.heading);
        const forwardZ = Math.cos(ghost.heading);
        const along = MathUtils.randFloatSpread(2 * smokeHalfLength);
        const side = MathUtils.randFloatSpread(2 * smokeHalfWidth);
        this._origin.set(
            ghost.x + forwardX * along + forwardZ * side,
            MathUtils.randFloat(smokeMinHeight, smokeMaxHeight),
            ghost.z + forwardZ * along - forwardX * side
        );
        const share = ghost.speed * smokeVelocityShare;
        this._velocity.set(
            forwardX * share + MathUtils.randFloatSpread(2 * smokeSpread),
            MathUtils.randFloat(0, smokeSpread),
            forwardZ * share + MathUtils.randFloatSpread(2 * smokeSpread)
        );
        this._smokeMaterial.emit(this._origin, this._velocity, MathUtils.randFloat(smokeMinSize, smokeMaxSize));
    }

    private _bindUniform(folder: FolderApi, node: UniformNode<'float', number>, label: string, max: number): void {
        folder.addBinding(node, 'value', { label, min: 0, max, step: max / 200 });
    }

    public override update(dt: number): void {
        super.update(dt);
        this._time.value += dt;
        this._smokeMaterial.update(dt);
        let count = 0;
        let index = 0;
        for (const ghost of GhostsModel.ghosts) {
            if (ghost.phase === GhostPhase.IDLE) {
                this._smokePending[index] = 0;
            } else {
                this._writeInstance(count++, ghost);
                this._emitSmoke(index, ghost, dt);
            }
            index++;
        }
        this._smoke.count = this._smokeMaterial.isActive ? GhostsThreeActor._SMOKE_COUNT : 0;
        this._mesh.count = count;
        if (count === 0) return;
        this._mesh.instanceMatrix.needsUpdate = true;
        this._presences.needsUpdate = true;
        this._exposures.needsUpdate = true;
        this._seeds.needsUpdate = true;
    }

    public override dispose(): void {
        this._material.dispose();
        this._mesh.dispose();
        this._smokeMaterial.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        super.setupDebug(folder);
        this._setupBodyDebug(DebugManager.getSectionFolder(DebugSectionId.GHOSTS, 'Ghost ships'));
        this._setupSmokeDebug(DebugManager.getSectionFolder(DebugSectionId.GHOSTS, 'Smoke'));
    }

    private _setupBodyDebug(folder: FolderApi): void {
        folder.addBinding(this._bodyColor, 'value', { label: 'bodyColor', color: { type: 'float' } });
        folder.addBinding(this._glowColor, 'value', { label: 'glowColor', color: { type: 'float' } });
        folder.addBinding(this._params, 'scale', { min: 0.5, max: 6, step: 0.1 });
        this._bindUniform(folder, this._litStrength, 'litStrength', 5);
        this._bindUniform(folder, this._rimWeight, 'rimWeight', 1);
        this._bindUniform(folder, this._visibleLight, 'visibleLight', 1);
        folder.addBinding(this._params, 'hoverHeight', { min: -2, max: 3, step: 0.05 });
        folder.addBinding(this._params, 'bobHeight', { min: 0, max: 2, step: 0.05 });
        folder.addBinding(this._params, 'bobSpeed', { min: 0, max: 5, step: 0.05 });
        folder.addBinding(this._params, 'rollAngle', { min: 0, max: 30, step: 0.5 });
        const tatterFolder = folder.addFolder({ title: 'Tatters', expanded: false });
        this._bindUniform(tatterFolder, this._tatterScale, 'tatterScale', 20);
        this._bindUniform(tatterFolder, this._riseSpeed, 'riseSpeed', 5);
        this._bindUniform(tatterFolder, this._edgeTatter, 'edgeTatter', 2);
        this._bindUniform(tatterFolder, this._topTatter, 'topTatter', 2);
        this._bindUniform(tatterFolder, this._tatterSoftness, 'tatterSoftness', 1);
        this._bindUniform(tatterFolder, this._trail, 'trail', 1);
        const swayFolder = folder.addFolder({ title: 'Sway', expanded: false });
        this._bindUniform(swayFolder, this._swayAmount, 'swayAmount', 0.5);
        this._bindUniform(swayFolder, this._swayFrequency, 'swayFrequency', 20);
        this._bindUniform(swayFolder, this._swaySpeed, 'swaySpeed', 10);
        this._bindUniform(swayFolder, this._exposedSway, 'exposedSway', 10);
        const burnFolder = folder.addFolder({ title: 'Burn', expanded: false });
        this._bindUniform(burnFolder, this._burnStrength, 'burnStrength', 10);
        this._bindUniform(burnFolder, this._burnWidth, 'burnWidth', 0.5);
        this._bindUniform(burnFolder, this._revealStrength, 'revealStrength', 5);
        this._bindUniform(burnFolder, this._dissolveScale, 'dissolveScale', 30);
        this._bindUniform(burnFolder, this._waterlineHeight, 'waterlineHeight', 5);
    }

    private _setupSmokeDebug(folder: FolderApi): void {
        this._smokeMaterial.setupDebug(folder);
        folder.addBinding(this._params, 'smokeRate', { min: 0, max: 120, step: 1 });
        folder.addBinding(this._params, 'smokeBurnRate', { min: 0, max: 10, step: 0.1 });
        folder.addBinding(this._params, 'smokeMinSize', { min: 0.1, max: 6, step: 0.05 });
        folder.addBinding(this._params, 'smokeMaxSize', { min: 0.1, max: 8, step: 0.05 });
        const emitterFolder = folder.addFolder({ title: 'Emitter details', expanded: false });
        emitterFolder.addBinding(this._params, 'smokeHalfLength', { min: 0, max: 6, step: 0.1 });
        emitterFolder.addBinding(this._params, 'smokeHalfWidth', { min: 0, max: 3, step: 0.05 });
        emitterFolder.addBinding(this._params, 'smokeMinHeight', { min: -1, max: 5, step: 0.05 });
        emitterFolder.addBinding(this._params, 'smokeMaxHeight', { min: -1, max: 6, step: 0.05 });
        emitterFolder.addBinding(this._params, 'smokeVelocityShare', { min: 0, max: 1, step: 0.01 });
        emitterFolder.addBinding(this._params, 'smokeSpread', { min: 0, max: 3, step: 0.05 });
    }
}

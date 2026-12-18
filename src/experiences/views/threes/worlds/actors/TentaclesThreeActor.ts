import { AssetId } from '@/constants/AssetId';
import { DebugSectionId } from '@/constants/DebugSectionId';
import { TentaclePhase } from '@/constants/TentaclePhase';
import DebugManager from '@/managers/DebugManager';
import ThreeAssetManager from '@/managers/threes/ThreeAssetManager';
import ToonThreeMaterial, { type ToonThreeMaterialParameters } from '@/materials/threes/toons/ToonThreeMaterial';
import TentaclesModel from '@/models/TentaclesModel';
import type HornThreeShader from '@/shaders/threes/HornThreeShader';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import type SheenThreeShader from '@/shaders/threes/SheenThreeShader';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { Color, InstancedMesh, Mesh, Vector4, type BufferGeometry, type Object3D } from 'three';
import {
    Fn,
    cos,
    diffuseColor,
    float,
    instanceIndex,
    interleavedGradientNoise,
    max,
    min,
    mix,
    normalGeometry,
    normalLocal,
    normalView,
    normalWorld,
    output,
    positionGeometry,
    positionViewDirection,
    positionWorld,
    screenCoordinate,
    sin,
    smoothstep,
    step,
    uniform,
    uniformArray,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node, UniformArrayNode, UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export default class TentaclesThreeActor extends ThreeActorBase {
    private static readonly _DEFAULT_MATERIAL_PARAMETERS: ToonThreeMaterialParameters = {
        color: 0x0c0a0a,
        shadowShade: 0.08,
        midShade: 0.4,
        midThreshold: 0,
        litThreshold: 0.5,
        lightBands: 2,
    };

    private static readonly _UP = vec3(0, 1, 0);
    private static readonly _TURN: number = Math.PI * 2;
    private static readonly _MIN_HALF_TURN: number = 1e-4;
    private static readonly _SIDE_WRITHE_SHARE: number = 0.6;
    private static readonly _SIDE_WRITHE_FREQUENCY_SHARE: number = 0.73;
    private static readonly _SIDE_WRITHE_OFFSET: number = 1.9;
    private static readonly _REVEALED_THRESHOLD: number = 0.001;
    private static readonly _DEFAULT_BRIGHTNESS: number = 0.25;
    private static readonly _DEFAULT_REVEAL_COLOR: number = 0xd8e4ff;
    private static readonly _DEFAULT_REVEAL_INTENSITY: number = 0.6;
    private static readonly _DEFAULT_REVEAL_RIM_START: number = 0.4;
    private static readonly _DEFAULT_THICKNESS: number = 1.7;
    private static readonly _DEFAULT_WIGGLE_AMOUNT: number = 0.04;
    private static readonly _DEFAULT_WIGGLE_FREQUENCY: number = 9;
    private static readonly _DEFAULT_WIGGLE_SPEED: number = 3;
    private static readonly _DEFAULT_WRITHE_AMOUNT: number = 0.05;
    private static readonly _DEFAULT_WRITHE_FREQUENCY: number = 5;
    private static readonly _DEFAULT_WRITHE_SPEED: number = 2.5;
    private static readonly _DEFAULT_LURE_COLOR: number = 0xcfe0ff;
    private static readonly _DEFAULT_LURE_INTENSITY: number = 0.8;
    private static readonly _DEFAULT_LURE_START: number = 0.9;
    private static readonly _DEFAULT_LURE_PULSE_SPEED: number = 2.5;

    private readonly _horn: HornThreeShader;
    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _lantern: LanternThreeShader;
    private readonly _lampBeam: LampBeamThreeShader;
    private readonly _sheen: SheenThreeShader;
    private readonly _time: UniformNode<'float', number> = uniform(0);
    private readonly _brightness: UniformNode<'float', number> = uniform(TentaclesThreeActor._DEFAULT_BRIGHTNESS);
    private readonly _revealColor: UniformNode<'color', Color> = uniform(
        new Color(TentaclesThreeActor._DEFAULT_REVEAL_COLOR)
    );
    private readonly _revealIntensity: UniformNode<'float', number> = uniform(
        TentaclesThreeActor._DEFAULT_REVEAL_INTENSITY
    );
    private readonly _revealRimStart: UniformNode<'float', number> = uniform(
        TentaclesThreeActor._DEFAULT_REVEAL_RIM_START
    );
    private readonly _thickness: UniformNode<'float', number> = uniform(TentaclesThreeActor._DEFAULT_THICKNESS);
    private readonly _wiggleAmount: UniformNode<'float', number> = uniform(TentaclesThreeActor._DEFAULT_WIGGLE_AMOUNT);
    private readonly _wiggleFrequency: UniformNode<'float', number> = uniform(
        TentaclesThreeActor._DEFAULT_WIGGLE_FREQUENCY
    );
    private readonly _wiggleSpeed: UniformNode<'float', number> = uniform(TentaclesThreeActor._DEFAULT_WIGGLE_SPEED);
    private readonly _writheAmount: UniformNode<'float', number> = uniform(TentaclesThreeActor._DEFAULT_WRITHE_AMOUNT);
    private readonly _writheFrequency: UniformNode<'float', number> = uniform(
        TentaclesThreeActor._DEFAULT_WRITHE_FREQUENCY
    );
    private readonly _writheSpeed: UniformNode<'float', number> = uniform(TentaclesThreeActor._DEFAULT_WRITHE_SPEED);
    private readonly _lureColor: UniformNode<'color', Color> = uniform(
        new Color(TentaclesThreeActor._DEFAULT_LURE_COLOR)
    );
    private readonly _lureIntensity: UniformNode<'float', number> = uniform(
        TentaclesThreeActor._DEFAULT_LURE_INTENSITY
    );
    private readonly _lureStart: UniformNode<'float', number> = uniform(TentaclesThreeActor._DEFAULT_LURE_START);
    private readonly _lurePulseSpeed: UniformNode<'float', number> = uniform(
        TentaclesThreeActor._DEFAULT_LURE_PULSE_SPEED
    );
    private readonly _bases: Vector4[];
    private readonly _poses: Vector4[];
    private readonly _details: Vector4[];
    private readonly _basesNode: UniformArrayNode<'vec4'>;
    private readonly _posesNode: UniformArrayNode<'vec4'>;
    private readonly _detailsNode: UniformArrayNode<'vec4'>;
    private readonly _geometry: BufferGeometry;
    private readonly _material: ToonThreeMaterial;
    private readonly _mesh: InstancedMesh;

    constructor(
        horn: HornThreeShader,
        noisyFog: NoisyFogThreeShader,
        lantern: LanternThreeShader,
        lampBeam: LampBeamThreeShader,
        sheen: SheenThreeShader
    ) {
        super();
        this._horn = horn;
        this._noisyFog = noisyFog;
        this._lantern = lantern;
        this._lampBeam = lampBeam;
        this._sheen = sheen;
        this._bases = this._generateSlots();
        this._poses = this._generateSlots();
        this._details = this._generateSlots();
        this._basesNode = uniformArray<'vec4'>(this._bases, 'vec4');
        this._posesNode = uniformArray<'vec4'>(this._poses, 'vec4');
        this._detailsNode = uniformArray<'vec4'>(this._details, 'vec4');
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private static _IsMesh(object: Object3D): object is Mesh {
        return object instanceof Mesh;
    }

    private _generateSlots(): Vector4[] {
        return Array.from({ length: TentaclesModel.poolSize }, () => new Vector4());
    }

    private _generateGeometry(): BufferGeometry {
        const meshes: Mesh[] = [];
        ThreeAssetManager.getGltf(AssetId.THREE_GLTF_TENTACLE).scene.traverse((child) => {
            if (TentaclesThreeActor._IsMesh(child)) meshes.push(child);
        });
        const source = meshes[0];
        if (!source) throw new Error('[TentaclesThreeActor]: the tentacle glTF holds no mesh');
        const geometry = source.geometry.clone();
        geometry.computeBoundingBox();
        const length = geometry.boundingBox?.max.y ?? 0;
        if (length <= 0) throw new Error('[TentaclesThreeActor]: the tentacle glTF has no length along y');
        geometry.scale(1 / length, 1 / length, 1 / length);
        return geometry;
    }

    private _generateMaterial(): ToonThreeMaterial {
        const material = new ToonThreeMaterial(TentaclesThreeActor._DEFAULT_MATERIAL_PARAMETERS);
        material.positionNode = this._generatePositionNode();
        const grazing = normalView.dot(positionViewDirection).abs().oneMinus();
        const edge = smoothstep(this._revealRimStart, 1, grazing);
        const revealStrength = this._horn.getRevealNode(positionWorld).min(1);
        const reveal = this._revealColor.mul(revealStrength).mul(edge).mul(this._revealIntensity);
        const isRevealed = step(TentaclesThreeActor._REVEALED_THRESHOLD, revealStrength);
        material.opacityNode = float(1).sub(this._noisyFog.getLostInFogNode().mul(float(1).sub(isRevealed)));
        material.alphaTestNode = interleavedGradientNoise(screenCoordinate.xy);
        const lanternLight = this._lantern.getLightNode(positionWorld, normalWorld);
        material.emissiveNode = diffuseColor.rgb.mul(material.getBandedLightNode(lanternLight));
        const beamLight = this._lampBeam.getLightNode(positionWorld);
        const fogLight = beamLight.max(this._lantern.getFalloffNode(positionWorld));
        const brightness = mix(float(1), this._brightness, fogLight);
        const sheen = this._sheen.getSheenNode(positionWorld);
        material.outputNode = vec4(
            output.rgb.mul(brightness).add(reveal).add(sheen).add(this._generateLureNode()),
            output.a
        );
        return material;
    }

    private _generatePositionNode(): Node<'vec3'> {
        return Fn(() => {
            const base = this._basesNode.element(instanceIndex);
            const pose = this._posesNode.element(instanceIndex);
            const along = positionGeometry.y.clamp(0, 1);
            const length = pose.w;
            const width = length.mul(this._thickness);
            const bodyShare = TentaclesModel.bodyShare;
            const bodyAlong = min(along, bodyShare);
            const tipAlong = max(along.sub(bodyShare), 0);
            const bodyTurn = pose.y.mul(bodyAlong.div(bodyShare));
            const tipTurn = pose.z.mul(tipAlong.div(1 - bodyShare));
            const centre = this._getArcNode(pose.x, bodyTurn, bodyAlong.mul(length)).add(
                this._getArcNode(pose.x.add(pose.y), tipTurn, tipAlong.mul(length))
            );
            const angle = pose.x.add(bodyTurn).add(tipTurn);
            const forward = vec3(sin(base.w), 0, cos(base.w));
            const side = vec3(cos(base.w), 0, sin(base.w).negate());
            const tangent = TentaclesThreeActor._UP.mul(cos(angle)).add(forward.mul(sin(angle)));
            const facing = forward.mul(cos(angle)).sub(TentaclesThreeActor._UP.mul(sin(angle)));
            const details = this._detailsNode.element(instanceIndex);
            const seed = details.x.mul(TentaclesThreeActor._TURN);
            const reach = along.mul(along).mul(length);
            const wave = along.mul(this._wiggleFrequency).sub(this._time.mul(this._wiggleSpeed)).add(seed);
            const wiggle = sin(wave).mul(this._wiggleAmount).mul(reach);
            const writhePhase = along.mul(this._writheFrequency).sub(this._time.mul(this._writheSpeed)).add(seed);
            const writhe = this._writheAmount.mul(reach).mul(details.y);
            const bendWrithe = sin(writhePhase).mul(writhe);
            const sideWrithe = sin(
                writhePhase
                    .mul(TentaclesThreeActor._SIDE_WRITHE_FREQUENCY_SHARE)
                    .add(TentaclesThreeActor._SIDE_WRITHE_OFFSET)
            ).mul(writhe.mul(TentaclesThreeActor._SIDE_WRITHE_SHARE));
            normalLocal.assign(
                side.mul(normalGeometry.x).add(tangent.mul(normalGeometry.y)).add(facing.mul(normalGeometry.z))
            );
            return base.xyz
                .add(forward.mul(centre.x))
                .add(TentaclesThreeActor._UP.mul(centre.y))
                .add(side.mul(positionGeometry.x.mul(width).add(wiggle).add(sideWrithe)))
                .add(facing.mul(positionGeometry.z.mul(width).add(bendWrithe)));
        })();
    }

    private _getArcNode(startAngle: Node<'float'>, turn: Node<'float'>, arcLength: Node<'float'>): Node<'vec2'> {
        const halfTurn = turn.mul(0.5).abs().max(TentaclesThreeActor._MIN_HALF_TURN);
        const middle = startAngle.add(turn.mul(0.5));
        return vec2(sin(middle), cos(middle)).mul(arcLength.mul(sin(halfTurn).div(halfTurn)));
    }

    private _generateLureNode(): Node<'vec3'> {
        const tip = smoothstep(this._lureStart, 1, positionGeometry.y);
        const pulse = sin(this._time.mul(this._lurePulseSpeed)).mul(0.25).add(0.75);
        return this._lureColor.mul(tip.mul(pulse).mul(this._lureIntensity));
    }

    private _generateMesh(): InstancedMesh {
        const mesh = new InstancedMesh(this._geometry, this._material, TentaclesModel.poolSize);
        mesh.frustumCulled = false;
        mesh.count = 0;
        this.add(mesh);
        return mesh;
    }

    public override update(dt: number): void {
        super.update(dt);
        this._time.value += dt;
        let count = 0;
        for (const tentacle of TentaclesModel.tentacles) {
            if (tentacle.phase === TentaclePhase.IDLE) continue;
            this._bases[count]?.set(tentacle.x, -tentacle.depth, tentacle.z, tentacle.heading);
            this._poses[count]?.set(tentacle.lean, tentacle.bend, tentacle.curl, tentacle.length);
            this._details[count]?.set(tentacle.seed, tentacle.writhe, 0, 0);
            count++;
        }
        this._mesh.count = count;
    }

    public override dispose(): void {
        this._material.dispose();
        this._geometry.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        super.setupDebug(folder);
        const tentaclesFolder = DebugManager.getSectionFolder(DebugSectionId.KRAKEN, 'Tentacles');
        tentaclesFolder.addBinding(this._brightness, 'value', { label: 'brightness', min: 0, max: 1, step: 0.01 });
        tentaclesFolder.addBinding(this._revealColor, 'value', { label: 'revealColor', color: { type: 'float' } });
        tentaclesFolder.addBinding(this._revealIntensity, 'value', {
            label: 'revealIntensity',
            min: 0,
            max: 3,
            step: 0.01,
        });
        tentaclesFolder.addBinding(this._lureColor, 'value', { label: 'lureColor', color: { type: 'float' } });
        tentaclesFolder.addBinding(this._lureIntensity, 'value', {
            label: 'lureIntensity',
            min: 0,
            max: 5,
            step: 0.01,
        });
        this._material.setupDebug(tentaclesFolder, 'Material');
        tentaclesFolder.addBinding(this._thickness, 'value', { label: 'thickness', min: 0.3, max: 3, step: 0.01 });
        const detailsFolder = tentaclesFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._wiggleAmount, 'value', { label: 'wiggleAmount', min: 0, max: 0.3, step: 0.005 });
        detailsFolder.addBinding(this._wiggleFrequency, 'value', {
            label: 'wiggleFrequency',
            min: 0,
            max: 30,
            step: 0.1,
        });
        detailsFolder.addBinding(this._wiggleSpeed, 'value', { label: 'wiggleSpeed', min: 0, max: 15, step: 0.1 });
        detailsFolder.addBinding(this._writheAmount, 'value', { label: 'writheAmount', min: 0, max: 0.3, step: 0.005 });
        detailsFolder.addBinding(this._writheFrequency, 'value', {
            label: 'writheFrequency',
            min: 0,
            max: 20,
            step: 0.1,
        });
        detailsFolder.addBinding(this._writheSpeed, 'value', { label: 'writheSpeed', min: 0, max: 15, step: 0.1 });
        detailsFolder.addBinding(this._lureStart, 'value', { label: 'lureStart', min: 0.5, max: 1, step: 0.005 });
        detailsFolder.addBinding(this._lurePulseSpeed, 'value', {
            label: 'lurePulseSpeed',
            min: 0,
            max: 10,
            step: 0.1,
        });
        detailsFolder.addBinding(this._revealRimStart, 'value', {
            label: 'revealRimStart',
            min: 0,
            max: 1,
            step: 0.01,
        });
    }
}

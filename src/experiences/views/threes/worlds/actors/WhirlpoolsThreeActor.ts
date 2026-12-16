import BoatModel from '@/models/BoatModel';
import TyphoonModel from '@/models/TyphoonModel';
import type HornThreeShader from '@/shaders/threes/HornThreeShader';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type Waves from '@/tools/Waves';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { Mesh, RingGeometry } from 'three';
import {
    atan,
    color,
    float,
    log,
    mix,
    modelWorldMatrix,
    output,
    positionGeometry,
    positionWorld,
    sin,
    smoothstep,
    uniform,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshStandardNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export default class WhirlpoolsThreeActor extends ThreeActorBase {
    private static readonly _POOL_SIZE: number = 6;
    private static readonly _SHOW_DISTANCE: number = 140;
    private static readonly _LIFT: number = 0.3;
    private static readonly _INNER_RADIUS: number = 0.02;
    private static readonly _THETA_SEGMENTS: number = 128;
    private static readonly _PHI_SEGMENTS: number = 30;
    private static readonly _FOAM_COLOR: number = 0xd6d6d6;
    private static readonly _HOLE_COLOR: number = 0x020202;
    private static readonly _WATER_COLOR: number = 0x0c0c0c;
    private static readonly _DISC_OPACITY: number = 0.9;
    private static readonly _REVEAL_COLOR: number = 0xd8e4ff;
    private static readonly _REVEAL_INTENSITY: number = 0.6;
    private static readonly _FOAM_LOW: number = 0.55;
    private static readonly _FOAM_HIGH: number = 0.9;
    private static readonly _RING_INNER_START: number = 0.2;
    private static readonly _RING_INNER_END: number = 0.4;
    private static readonly _EDGE_START: number = 0.75;
    private static readonly _HOLE_START: number = 0.12;
    private static readonly _HOLE_END: number = 0.4;
    private static readonly _DEFAULT_FOAM_GLINT: number = 0.35;
    private static readonly _DEFAULT_ARMS: number = 4;
    private static readonly _DEFAULT_TWIST: number = 3;
    private static readonly _DEFAULT_SPIN: number = 1.2;

    private readonly _waves: Waves;
    private readonly _horn: HornThreeShader;
    private readonly _lampBeam: LampBeamThreeShader;
    private readonly _foamGlint: UniformNode<'float', number> = uniform(WhirlpoolsThreeActor._DEFAULT_FOAM_GLINT);
    private readonly _arms: UniformNode<'float', number> = uniform(WhirlpoolsThreeActor._DEFAULT_ARMS);
    private readonly _twist: UniformNode<'float', number> = uniform(WhirlpoolsThreeActor._DEFAULT_TWIST);
    private readonly _spin: UniformNode<'float', number> = uniform(WhirlpoolsThreeActor._DEFAULT_SPIN);
    private readonly _geometry: RingGeometry;
    private readonly _material: MeshStandardNodeMaterial;
    private readonly _meshes: Mesh[];

    constructor(waves: Waves, horn: HornThreeShader, lampBeam: LampBeamThreeShader) {
        super();
        this._waves = waves;
        this._horn = horn;
        this._lampBeam = lampBeam;
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._meshes = this._generateMeshes();
    }

    private _generateGeometry(): RingGeometry {
        const geometry = new RingGeometry(
            WhirlpoolsThreeActor._INNER_RADIUS,
            1,
            WhirlpoolsThreeActor._THETA_SEGMENTS,
            WhirlpoolsThreeActor._PHI_SEGMENTS
        );
        geometry.rotateX(-Math.PI / 2);
        return geometry;
    }

    private _generateMaterial(): MeshStandardNodeMaterial {
        const material = new MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.5 });
        const radius = positionGeometry.xz.length();
        const angle = atan(positionGeometry.z, positionGeometry.x);
        const phase = angle.sub(this._waves.timeNode.mul(this._spin)).mul(this._arms).add(log(radius).mul(this._twist));
        const spiral = sin(phase).mul(0.5).add(0.5);
        const ring = smoothstep(WhirlpoolsThreeActor._RING_INNER_START, WhirlpoolsThreeActor._RING_INNER_END, radius);
        const edge = float(1).sub(smoothstep(WhirlpoolsThreeActor._EDGE_START, 1, radius));
        const foam = smoothstep(WhirlpoolsThreeActor._FOAM_LOW, WhirlpoolsThreeActor._FOAM_HIGH, spiral).mul(ring);
        const hole = float(1).sub(smoothstep(WhirlpoolsThreeActor._HOLE_START, WhirlpoolsThreeActor._HOLE_END, radius));
        const water = mix(color(WhirlpoolsThreeActor._WATER_COLOR), color(WhirlpoolsThreeActor._FOAM_COLOR), foam);
        material.positionNode = this._generatePositionNode();
        material.colorNode = mix(water, color(WhirlpoolsThreeActor._HOLE_COLOR), hole);
        material.opacityNode = edge.mul(WhirlpoolsThreeActor._DISC_OPACITY);
        const glint = color(WhirlpoolsThreeActor._FOAM_COLOR)
            .mul(foam)
            .mul(this._lampBeam.getLightNode(positionWorld))
            .mul(this._foamGlint);
        material.outputNode = output.add(vec4(this._generateRevealNode(foam).add(glint), 0));
        return material;
    }

    private _generatePositionNode(): Node<'vec3'> {
        const worldPositionXZ = modelWorldMatrix.mul(vec4(positionGeometry, 1)).xz;
        const height = this._waves.getHeightNode(worldPositionXZ).add(WhirlpoolsThreeActor._LIFT);
        return vec3(positionGeometry.x, height, positionGeometry.z);
    }

    private _generateRevealNode(foam: Node<'float'>): Node<'vec3'> {
        return color(WhirlpoolsThreeActor._REVEAL_COLOR)
            .mul(this._horn.getRevealNode(positionWorld).min(1))
            .mul(foam)
            .mul(WhirlpoolsThreeActor._REVEAL_INTENSITY);
    }

    private _generateMeshes(): Mesh[] {
        const meshes: Mesh[] = [];
        for (let index = 0; index < WhirlpoolsThreeActor._POOL_SIZE; index++) {
            const mesh = new Mesh(this._geometry, this._material);
            mesh.visible = false;
            mesh.frustumCulled = false;
            this.add(mesh);
            meshes.push(mesh);
        }
        return meshes;
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        for (const mesh of this._meshes) mesh.visible = false;
    }

    private _getMesh(index: number): Mesh {
        const mesh = this._meshes[index];
        if (!mesh) throw new Error(`[WhirlpoolsThreeActor]: no whirlpool mesh at index ${index}`);
        return mesh;
    }

    public override update(dt: number): void {
        super.update(dt);
        const radius = TyphoonModel.whirlpoolRadius;
        const showDistance = WhirlpoolsThreeActor._SHOW_DISTANCE + radius;
        let shown = 0;
        for (let index = 0; index < TyphoonModel.whirlpoolCount && shown < WhirlpoolsThreeActor._POOL_SIZE; index++) {
            const x = TyphoonModel.getWhirlpoolX(index);
            const z = TyphoonModel.getWhirlpoolZ(index);
            if (Math.hypot(x - BoatModel.x, z - BoatModel.z) > showDistance) continue;
            const mesh = this._getMesh(shown++);
            mesh.position.set(x, 0, z);
            mesh.scale.set(radius, 1, radius);
            mesh.visible = true;
        }
        for (let index = shown; index < WhirlpoolsThreeActor._POOL_SIZE; index++) this._getMesh(index).visible = false;
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const whirlpoolsFolder = folder.addFolder({ title: 'Whirlpools', expanded: false });
        super.setupDebug(whirlpoolsFolder);
        whirlpoolsFolder.addBinding(this._arms, 'value', { label: 'arms', min: 1, max: 10, step: 1 });
        whirlpoolsFolder.addBinding(this._twist, 'value', { label: 'twist', min: 0, max: 10, step: 0.1 });
        whirlpoolsFolder.addBinding(this._spin, 'value', { label: 'spin', min: -5, max: 5, step: 0.05 });
        whirlpoolsFolder.addBinding(this._foamGlint, 'value', { label: 'foamGlint', min: 0, max: 2, step: 0.01 });
    }
}

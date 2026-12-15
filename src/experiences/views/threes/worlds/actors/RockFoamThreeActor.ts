import RocksModel from '@/models/RocksModel';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import type Waves from '@/tools/Waves';
import NoiseTextureUtils from '@/utils/NoiseTextureUtils';
import type RocksThreeActor from '@/views/threes/worlds/actors/RocksThreeActor';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { AdditiveBlending, Color, InstancedMesh, Matrix4, PlaneGeometry, Vector3, type CanvasTexture } from 'three';
import { abs, float, max, positionLocal, positionWorld, smoothstep, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export default class RockFoamThreeActor extends ThreeActorBase {
    private static readonly _SEGMENTS: number = 6;
    private static readonly _HALF_SIDE: number = 0.5;
    private static readonly _MARGIN: number = 0.45;
    private static readonly _LIFT: number = 0.05;
    private static readonly _TEXTURE_SIZE: number = 128;
    private static readonly _TEXTURE_NOISE_SCALE: number = 8;
    private static readonly _TEXTURE_SEED: number = 11;
    private static readonly _BREAKUP_TILES_PER_METER: number = 0.45;
    private static readonly _BREAKUP_DRIFT: number = 0.12;
    private static readonly _BREAKUP_START: number = 0.35;
    private static readonly _BREAKUP_END: number = 0.6;
    private static readonly _DEFAULT_COLOR: number = 0xd0d0d0;
    private static readonly _DEFAULT_OPACITY: number = 0.8;
    private static readonly _AMBIENT_LIGHT: number = 0.02;
    private static readonly _UP: Vector3 = new Vector3(0, 1, 0);

    private readonly _waves: Waves;
    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _lampBeam: LampBeamThreeShader;
    private readonly _lantern: LanternThreeShader;
    private readonly _color: UniformNode<'color', Color> = uniform(new Color(RockFoamThreeActor._DEFAULT_COLOR));
    private readonly _opacity: UniformNode<'float', number> = uniform(RockFoamThreeActor._DEFAULT_OPACITY);
    private readonly _texture: CanvasTexture;
    private readonly _geometry: PlaneGeometry;
    private readonly _material: MeshBasicNodeMaterial;
    private readonly _mesh: InstancedMesh;
    private readonly _rocks: RocksThreeActor;
    private readonly _rockMatrix = new Matrix4();
    private readonly _foamMatrix = new Matrix4();
    private readonly _xAxis = new Vector3();
    private readonly _zAxis = new Vector3();
    private _isDirty = true;

    constructor(
        waves: Waves,
        noisyFog: NoisyFogThreeShader,
        lampBeam: LampBeamThreeShader,
        lantern: LanternThreeShader,
        rocks: RocksThreeActor
    ) {
        super();
        this._rocks = rocks;
        this._waves = waves;
        this._noisyFog = noisyFog;
        this._lampBeam = lampBeam;
        this._lantern = lantern;
        this._texture = this._generateTexture();
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private _generateTexture(): CanvasTexture {
        return NoiseTextureUtils.CreateNoise(
            RockFoamThreeActor._TEXTURE_SIZE,
            RockFoamThreeActor._TEXTURE_NOISE_SCALE,
            RockFoamThreeActor._TEXTURE_SEED
        );
    }

    private _generateGeometry(): PlaneGeometry {
        const geometry = new PlaneGeometry(2, 2, RockFoamThreeActor._SEGMENTS, RockFoamThreeActor._SEGMENTS);
        geometry.rotateX(-Math.PI / 2);
        return geometry;
    }

    private _generateMaterial(): MeshBasicNodeMaterial {
        const material = new MeshBasicNodeMaterial({
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            fog: false,
        });
        material.positionNode = this._generatePositionNode();
        material.colorNode = this._generateColorNode().mul(this._noisyFog.getVisibilityNode());
        material.opacityNode = this._generateFoamNode().mul(this._opacity);
        return material;
    }

    private _generatePositionNode(): Node<'vec3'> {
        const height = this._waves.getSurfaceHeightNode(positionLocal.xz).add(RockFoamThreeActor._LIFT);
        return vec3(positionLocal.x, height, positionLocal.z);
    }

    private _generateColorNode(): Node<'vec3'> {
        const light = this._lantern
            .getLightNode(positionWorld, vec3(RockFoamThreeActor._UP))
            .add(this._lampBeam.getLightNode(positionWorld))
            .add(RockFoamThreeActor._AMBIENT_LIGHT);
        return light.mul(this._color);
    }

    private _generateFoamNode(): Node<'float'> {
        const reach = RockFoamThreeActor._HALF_SIDE + RockFoamThreeActor._MARGIN;
        const side = RockFoamThreeActor._HALF_SIDE / reach;
        const outside = max(abs(uv().mul(2).sub(1)).sub(side), 0).length();
        const ring = float(1).sub(smoothstep(0, 1 - side, outside));
        const drift = vec2(this._waves.timeNode.mul(RockFoamThreeActor._BREAKUP_DRIFT), 0);
        const coordinates = positionLocal.xz.mul(RockFoamThreeActor._BREAKUP_TILES_PER_METER).add(drift);
        const breakup = texture(this._texture, coordinates).r;
        return smoothstep(RockFoamThreeActor._BREAKUP_START, RockFoamThreeActor._BREAKUP_END, breakup.mul(ring));
    }

    private _generateMesh(): InstancedMesh {
        const mesh = new InstancedMesh(this._geometry, this._material, RocksModel.maxCount);
        mesh.count = 0;
        this.add(mesh);
        return mesh;
    }

    public override init(): void {
        this.reset();
        super.init();
        this._isDirty = true;
        this._addCallbacks();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        RocksModel.onChange.add(this._onRocksChange);
    }

    private _removeCallbacks(): void {
        RocksModel.onChange.remove(this._onRocksChange);
    }

    private readonly _onRocksChange = (): void => {
        this._isDirty = true;
    };

    private _updateInstances(): void {
        const reach = RockFoamThreeActor._HALF_SIDE + RockFoamThreeActor._MARGIN;
        for (let index = 0; index < RocksModel.count; index++) {
            this._rocks.getRockMatrix(index, this._rockMatrix);
            const elements = this._rockMatrix.elements;
            const waterline = -elements[13] / elements[5];
            this._xAxis.set(elements[0], 0, elements[2]).multiplyScalar(reach);
            this._zAxis.set(elements[8], 0, elements[10]).multiplyScalar(reach);
            this._foamMatrix
                .makeBasis(this._xAxis, RockFoamThreeActor._UP, this._zAxis)
                .setPosition(elements[4] * waterline + elements[12], 0, elements[6] * waterline + elements[14]);
            this._mesh.setMatrixAt(index, this._foamMatrix);
        }
        this._mesh.count = RocksModel.count;
        this._mesh.instanceMatrix.needsUpdate = true;
        this._mesh.computeBoundingSphere();
        this._isDirty = false;
    }

    public override update(dt: number): void {
        super.update(dt);
        if (this._isDirty) this._updateInstances();
    }

    public override dispose(): void {
        this._texture.dispose();
        this._geometry.dispose();
        this._material.dispose();
        this._mesh.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const foamFolder = folder.addFolder({ title: 'Rock Foam', expanded: false });
        super.setupDebug(foamFolder);
        foamFolder.addBinding(this._color, 'value', { label: 'color', color: { type: 'float' } });
        foamFolder.addBinding(this._opacity, 'value', { label: 'opacity', min: 0, max: 1, step: 0.01 });
    }
}

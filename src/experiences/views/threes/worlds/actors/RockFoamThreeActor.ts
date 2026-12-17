import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import RocksModel from '@/models/RocksModel';
import type FoamThreeShader from '@/shaders/threes/FoamThreeShader';
import type RocksThreeActor from '@/views/threes/worlds/actors/RocksThreeActor';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { AdditiveBlending, InstancedMesh, Matrix4, PlaneGeometry, Vector3 } from 'three';
import { abs, float, max, renderGroup, smoothstep, uniform, uv } from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export default class RockFoamThreeActor extends ThreeActorBase {
    private static readonly _SEGMENTS: number = 6;
    private static readonly _HALF_SIDE: number = 0.5;
    private static readonly _DEFAULT_MARGIN: number = 0.45;
    private static readonly _UP: Vector3 = new Vector3(0, 1, 0);

    private readonly _foam: FoamThreeShader;
    private readonly _margin: UniformNode<'float', number> = uniform(RockFoamThreeActor._DEFAULT_MARGIN).setGroup(
        renderGroup
    );
    private readonly _geometry: PlaneGeometry;
    private readonly _material: MeshBasicNodeMaterial;
    private readonly _mesh: InstancedMesh;
    private readonly _rocks: RocksThreeActor;
    private readonly _rockMatrix = new Matrix4();
    private readonly _foamMatrix = new Matrix4();
    private readonly _xAxis = new Vector3();
    private readonly _zAxis = new Vector3();
    private _isDirty = true;

    constructor(foam: FoamThreeShader, rocks: RocksThreeActor) {
        super();
        this._rocks = rocks;
        this._foam = foam;
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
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
        material.positionNode = this._foam.getPositionNode();
        material.colorNode = this._foam.getColorNode();
        material.opacityNode = this._foam.getOpacityNode(this._generateRingNode());
        return material;
    }

    private _generateRingNode(): Node<'float'> {
        const side = float(RockFoamThreeActor._HALF_SIDE).div(this._margin.add(RockFoamThreeActor._HALF_SIDE));
        const outside = max(abs(uv().mul(2).sub(1)).sub(side), 0).length();
        return float(1).sub(smoothstep(0, float(1).sub(side), outside));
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
        const reach = RockFoamThreeActor._HALF_SIDE + this._margin.value;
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
        this._foam.dispose();
        this._geometry.dispose();
        this._material.dispose();
        this._mesh.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        super.setupDebug(folder);
        DebugManager.getSectionFolder(DebugSectionId.ROCKS, 'Foam around rocks')
            .addBinding(this._margin, 'value', { label: 'margin', min: 0, max: 2, step: 0.01 })
            .on('change', () => {
                this._isDirty = true;
            });
        this._foam.setupDebug(DebugManager.getSectionFolder(DebugSectionId.SEA, 'Sea'));
    }
}

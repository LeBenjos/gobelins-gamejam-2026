import RocksModel from '@/models/RocksModel';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { BoxGeometry, InstancedMesh, MeshStandardMaterial, Object3D, type MeshStandardMaterialParameters } from 'three';

export default class RocksThreeActor extends ThreeActorBase {
    private static readonly _DEFAULT_MATERIAL_OPTIONS: MeshStandardMaterialParameters = {
        color: 0x5c6068,
        roughness: 0.85,
    };

    private static readonly _SINK: number = 0.6;

    private readonly _geometry: BoxGeometry;
    private readonly _material: MeshStandardMaterial;
    private readonly _mesh: InstancedMesh;
    private readonly _instance = new Object3D();
    private _isDirty = true;

    constructor() {
        super();
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private _generateGeometry(): BoxGeometry {
        const geometry = new BoxGeometry();
        geometry.translate(0, 0.5, 0);
        return geometry;
    }

    private _generateMaterial(): MeshStandardMaterial {
        return new MeshStandardMaterial(RocksThreeActor._DEFAULT_MATERIAL_OPTIONS);
    }

    private _generateMesh(): InstancedMesh {
        const mesh = new InstancedMesh(this._geometry, this._material, RocksModel.maxCount);
        mesh.count = 0;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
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
        for (let index = 0; index < RocksModel.count; index++) {
            const size = RocksModel.getSize(index);
            this._instance.position.set(RocksModel.getX(index), -RocksThreeActor._SINK, RocksModel.getZ(index));
            this._instance.rotation.y = RocksModel.getRotation(index);
            this._instance.scale.setScalar(size);
            this._instance.updateMatrix();
            this._mesh.setMatrixAt(index, this._instance.matrix);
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
        this._geometry.dispose();
        this._material.dispose();
        this._mesh.dispose();
        super.dispose();
    }
}

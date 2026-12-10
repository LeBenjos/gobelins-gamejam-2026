import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { Mesh, MeshStandardMaterial, PlaneGeometry, type MeshStandardMaterialParameters } from 'three';

export default class FloorThreeActor extends ThreeActorBase {
    private static readonly _DEFAULT_SIZE: number = 6;
    private static readonly _DEFAULT_MATERIAL_OPTIONS: MeshStandardMaterialParameters = {
        color: 0xaaaaaa,
        roughness: 0.9,
    };

    private readonly _geometry: PlaneGeometry;
    private readonly _material: MeshStandardMaterial;
    private readonly _mesh: Mesh;

    constructor() {
        super();
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private _generateGeometry(): PlaneGeometry {
        return new PlaneGeometry(FloorThreeActor._DEFAULT_SIZE, FloorThreeActor._DEFAULT_SIZE);
    }

    private _generateMaterial(): MeshStandardMaterial {
        return new MeshStandardMaterial(FloorThreeActor._DEFAULT_MATERIAL_OPTIONS);
    }

    private _generateMesh(): Mesh {
        const mesh = new Mesh(this._geometry, this._material);
        mesh.rotation.x = -Math.PI / 2;
        mesh.receiveShadow = true;
        this.add(mesh);
        return mesh;
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        super.dispose();
    }
}

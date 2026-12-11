import AxisInputThreeBehavior from '@/behaviors/threes/AxisInputThreeBehavior';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { BoxGeometry, Mesh, MeshStandardMaterial, type MeshStandardMaterialParameters } from 'three';
import type { FolderApi } from 'tweakpane';

export default class CubeThreeActor extends ThreeActorBase {
    private static readonly _DEFAULT_SIZE: number = 0.5;
    private static readonly _DEFAULT_MATERIAL_OPTIONS: MeshStandardMaterialParameters = {
        color: 0xffffff,
        roughness: 0.4,
    };

    private readonly _geometry: BoxGeometry;
    private readonly _material: MeshStandardMaterial;
    private readonly _mesh: Mesh<BoxGeometry, MeshStandardMaterial>;
    private readonly _axisInputBehavior: AxisInputThreeBehavior;

    constructor() {
        super();
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
        this._axisInputBehavior = this._generateAxisInputBehavior();
    }

    private _generateGeometry(): BoxGeometry {
        return new BoxGeometry(
            CubeThreeActor._DEFAULT_SIZE,
            CubeThreeActor._DEFAULT_SIZE,
            CubeThreeActor._DEFAULT_SIZE
        );
    }

    private _generateMaterial(): MeshStandardMaterial {
        return new MeshStandardMaterial(CubeThreeActor._DEFAULT_MATERIAL_OPTIONS);
    }

    private _generateMesh(): Mesh<BoxGeometry, MeshStandardMaterial> {
        const mesh = new Mesh(this._geometry, this._material);
        mesh.position.y = CubeThreeActor._DEFAULT_SIZE / 2;
        mesh.castShadow = true;
        this.add(mesh);
        return mesh;
    }

    private _generateAxisInputBehavior(): AxisInputThreeBehavior {
        return this._addBehavior(new AxisInputThreeBehavior(this._mesh));
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const cubeFolder = folder.addFolder({ title: 'Cube', expanded: false });
        super.setupDebug(cubeFolder);
    }

    public get mesh(): Mesh<BoxGeometry, MeshStandardMaterial> {
        return this._mesh;
    }
}

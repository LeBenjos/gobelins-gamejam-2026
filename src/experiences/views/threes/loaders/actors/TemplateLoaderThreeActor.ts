import LoaderThreeMaterial from '@/materials/threes/loaders/LoaderThreeMaterial';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { Mesh, PlaneGeometry } from 'three';

export default class TemplateLoaderThreeActor extends ThreeActorBase {
    private static readonly _DEFAULT_GEOMETRY_WIDTH: number = 2;
    private static readonly _DEFAULT_GEOMETRY_HEIGHT: number = 2;
    private static readonly _DEFAULT_GEOMETRY_WIDTH_SEGMENTS: number = 1;
    private static readonly _DEFAULT_GEOMETRY_HEIGHT_SEGMENTS: number = 1;

    private readonly _geometry: PlaneGeometry;
    private readonly _material: LoaderThreeMaterial;
    private readonly _mesh: Mesh;

    constructor() {
        super();

        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private _generateGeometry(): PlaneGeometry {
        return new PlaneGeometry(
            TemplateLoaderThreeActor._DEFAULT_GEOMETRY_WIDTH,
            TemplateLoaderThreeActor._DEFAULT_GEOMETRY_HEIGHT,
            TemplateLoaderThreeActor._DEFAULT_GEOMETRY_WIDTH_SEGMENTS,
            TemplateLoaderThreeActor._DEFAULT_GEOMETRY_HEIGHT_SEGMENTS
        );
    }

    private _generateMaterial(): LoaderThreeMaterial {
        return new LoaderThreeMaterial();
    }

    private _generateMesh(): Mesh {
        const mesh = new Mesh(this._geometry, this._material);
        mesh.frustumCulled = false;
        this.add(mesh);
        return mesh;
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        super.dispose();
    }

    public get material(): LoaderThreeMaterial {
        return this._material;
    }
}

import TemplateThreeBehavior from '@/behaviors/threes/TemplateThreeBehavior';
import { AssetId } from '@/constants/AssetId';
import ThreeAssetManager from '@/managers/threes/ThreeAssetManager';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { BoxGeometry, Mesh, MeshStandardMaterial, type MeshStandardMaterialParameters } from 'three';
import type { FolderApi } from 'tweakpane';

export default class TemplateMesh2ThreeActor extends ThreeActorBase {
    private static readonly _DEFAULT_GEOMETRY_WIDTH: number = 2;
    private static readonly _DEFAULT_GEOMETRY_HEIGHT: number = 2;
    private static readonly _DEFAULT_GEOMETRY_DEPTH: number = 2;
    private static readonly _DEFAULT_GEOMETRY_WIDTH_SEGMENTS: number = 1;
    private static readonly _DEFAULT_GEOMETRY_HEIGHT_SEGMENTS: number = 1;
    private static readonly _DEFAULT_GEOMETRY_DEPTH_SEGMENTS: number = 1;
    private static readonly _DEFAULT_NORMAL_MAP_REPEAT: number = 1.5;
    private static readonly _DEFAULT_MATERIAL_OPTIONS: MeshStandardMaterialParameters = {
        color: 0xffffff,
        metalness: 0.7,
        roughness: 0.2,
    };
    private static readonly _ROTATION_SPEED: number = 0.25;

    private readonly _geometry: BoxGeometry;
    private readonly _material: MeshStandardMaterial;
    private readonly _mesh: Mesh;
    private readonly _templateBehavior: TemplateThreeBehavior;

    constructor() {
        super();

        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
        this._templateBehavior = this._generateTemplateBehavior();
    }

    private _generateGeometry(): BoxGeometry {
        return new BoxGeometry(
            TemplateMesh2ThreeActor._DEFAULT_GEOMETRY_WIDTH,
            TemplateMesh2ThreeActor._DEFAULT_GEOMETRY_HEIGHT,
            TemplateMesh2ThreeActor._DEFAULT_GEOMETRY_DEPTH,
            TemplateMesh2ThreeActor._DEFAULT_GEOMETRY_WIDTH_SEGMENTS,
            TemplateMesh2ThreeActor._DEFAULT_GEOMETRY_HEIGHT_SEGMENTS,
            TemplateMesh2ThreeActor._DEFAULT_GEOMETRY_DEPTH_SEGMENTS
        );
    }

    private _generateMaterial(): MeshStandardMaterial {
        const normalMap = ThreeAssetManager.getTexture(AssetId.THREE_TEXTURE_TEMPLATE).clone();
        normalMap.repeat.setScalar(TemplateMesh2ThreeActor._DEFAULT_NORMAL_MAP_REPEAT);

        return new MeshStandardMaterial({
            ...TemplateMesh2ThreeActor._DEFAULT_MATERIAL_OPTIONS,
            normalMap,
        });
    }

    private _generateMesh(): Mesh {
        const mesh = new Mesh(this._geometry, this._material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.add(mesh);
        return mesh;
    }

    private _generateTemplateBehavior(): TemplateThreeBehavior {
        return this._addBehavior(
            new TemplateThreeBehavior(this._mesh, { speed: TemplateMesh2ThreeActor._ROTATION_SPEED })
        );
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.normalMap?.dispose();
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const templateMeshFolder = folder.addFolder({ title: 'Template Mesh', expanded: false });
        super.setupDebug(templateMeshFolder);
    }
}

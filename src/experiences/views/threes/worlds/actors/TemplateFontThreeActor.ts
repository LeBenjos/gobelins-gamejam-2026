import { AssetId } from '@/constants/AssetId';
import ThreeAssetManager from '@/managers/threes/ThreeAssetManager';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { Mesh, MeshStandardMaterial, type MeshStandardMaterialParameters } from 'three';
import { TextGeometry, type TextGeometryParameters } from 'three/addons/geometries/TextGeometry.js';

export default class TemplateFontThreeActor extends ThreeActorBase {
    private static readonly _DEFAULT_TEXT: string = 'Hello boilerplate!';
    private static readonly _DEFAULT_TEXT_OPTIONS: Omit<TextGeometryParameters, 'font'> = {
        size: 0.25,
        depth: 0.01,
        curveSegments: 4,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.02,
        bevelOffset: 0,
        bevelSegments: 2,
    };
    private static readonly _DEFAULT_MATERIAL_OPTIONS: MeshStandardMaterialParameters = {
        color: 0xffffff,
        metalness: 0.7,
        roughness: 0.2,
    };
    private static readonly _DEFAULT_POSITION_Y: number = 3;

    private readonly _geometry: TextGeometry;
    private readonly _material: MeshStandardMaterial;
    private readonly _mesh: Mesh;

    constructor() {
        super();

        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();

        this.position.y = TemplateFontThreeActor._DEFAULT_POSITION_Y;
    }

    private _generateGeometry(): TextGeometry {
        const geometry = new TextGeometry(TemplateFontThreeActor._DEFAULT_TEXT, {
            ...TemplateFontThreeActor._DEFAULT_TEXT_OPTIONS,
            font: ThreeAssetManager.getFont(AssetId.THREE_FONT_TEMPLATE),
        });
        geometry.center();
        return geometry;
    }

    private _generateMaterial(): MeshStandardMaterial {
        return new MeshStandardMaterial(TemplateFontThreeActor._DEFAULT_MATERIAL_OPTIONS);
    }

    private _generateMesh(): Mesh {
        const mesh = new Mesh(this._geometry, this._material);
        this.add(mesh);
        return mesh;
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        super.dispose();
    }
}

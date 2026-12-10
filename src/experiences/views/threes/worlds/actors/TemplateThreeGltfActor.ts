import TemplateThreeBehavior from '@/behaviors/threes/TemplateThreeBehavior';
import { AssetId } from '@/constants/AssetId';
import ThreeGltfActorBase from '@/views/threes/bases/actors/ThreeGltfActorBase';
import { Vector3 } from 'three';
import type { FolderApi } from 'tweakpane';

export default class TemplateThreeGltfActor extends ThreeGltfActorBase {
    private static readonly _DEFAULT_POSITION: Vector3 = new Vector3(0, 1, 0);
    private static readonly _ROTATION_SPEED: number = 0.25;

    private readonly _templateBehavior: TemplateThreeBehavior;

    constructor() {
        super(AssetId.THREE_GLTF_TEMPLATE, {
            castShadow: true,
            receiveShadow: true,
        });
        this.position.copy(TemplateThreeGltfActor._DEFAULT_POSITION);
        this._templateBehavior = this._generateTemplateBehavior();
    }

    private _generateTemplateBehavior(): TemplateThreeBehavior {
        return this._addBehavior(
            new TemplateThreeBehavior(this._gltfObject, { speed: TemplateThreeGltfActor._ROTATION_SPEED })
        );
    }

    public override setupDebug(folder: FolderApi): void {
        const templateGltfFolder = folder.addFolder({ title: 'Template Gltf', expanded: false });
        super.setupDebug(templateGltfFolder);
        templateGltfFolder.addBinding(this.position, 'y', { min: -1, max: 1, step: 0.01 });
    }
}

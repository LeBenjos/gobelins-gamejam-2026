import type { AssetId } from '@/constants/AssetId';
import type { Object3DId } from '@/constants/Object3DId';
import ThreeAssetManager from '@/managers/threes/ThreeAssetManager';
import { Mesh, SkinnedMesh, type Object3D } from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import ThreeActorBase from './ThreeActorBase';

export interface ThreeGltfActorParams {
    object3DId?: Object3DId;
    castShadow?: boolean;
    receiveShadow?: boolean;
}

export default abstract class ThreeGltfActorBase extends ThreeActorBase {
    protected readonly _assetId: AssetId;
    protected readonly _params: ThreeGltfActorParams;
    protected readonly _gltfObject: Object3D;

    constructor(assetId: AssetId, params: ThreeGltfActorParams = {}) {
        super();
        this._assetId = assetId;
        this._params = params;

        this._gltfObject = this._generateGltfObject();
    }

    private _generateGltfObject(): Object3D {
        const sourceScene = ThreeAssetManager.getGltf(this._assetId).scene;
        const clonedScene = SkeletonUtils.clone(sourceScene);

        let gltfObject: Object3D;
        if (this._params.object3DId) {
            const target = clonedScene.getObjectByName(this._params.object3DId);
            if (!target)
                throw new Error(
                    `[ThreeGltfActorBase]: Object3D '${this._params.object3DId}' not found in glTF '${this._assetId}'. Available names: ${this._getObjectNames(clonedScene).join(', ')}`
                );
            gltfObject = target;
        } else {
            gltfObject = clonedScene;
        }

        gltfObject.traverse((child) => {
            if (child instanceof Mesh) {
                if (this._params.castShadow !== undefined) child.castShadow = this._params.castShadow;
                if (this._params.receiveShadow !== undefined) child.receiveShadow = this._params.receiveShadow;
            }
        });

        this.add(gltfObject);
        return gltfObject;
    }

    protected _getObjectByName<T extends Object3D>(name: Object3DId, type: new (...args: never[]) => T): T {
        const object = this._gltfObject.getObjectByName(name);
        if (!object) {
            throw new Error(
                `[ThreeGltfActorBase]: Object3D '${name}' not found in '${this._params.object3DId ?? this._assetId}'. Available names: ${this._getObjectNames(this._gltfObject).join(', ')}`
            );
        }
        if (!(object instanceof type)) {
            throw new Error(
                `[ThreeGltfActorBase]: Object3D '${name}' in '${this._params.object3DId ?? this._assetId}' is a ${object.type}, not a ${type.name}`
            );
        }
        return object;
    }

    private _getObjectNames(root: Object3D): string[] {
        const names: string[] = [];
        root.traverse((child) => {
            if (child.name) names.push(child.name);
        });
        return names;
    }

    public override update(dt: number): void {
        super.update(dt);
    }

    public override dispose(): void {
        this._gltfObject.traverse((child) => {
            if (child instanceof SkinnedMesh) child.skeleton.dispose();
        });
        super.dispose();
    }
}

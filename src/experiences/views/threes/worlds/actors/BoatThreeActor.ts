import BoatMotionThreeBehavior from '@/behaviors/threes/BoatMotionThreeBehavior';
import HullBlinkThreeBehavior from '@/behaviors/threes/HullBlinkThreeBehavior';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { BoxGeometry, Mesh, MeshStandardMaterial, Vector3, type MeshStandardMaterialParameters } from 'three';
import type { FolderApi } from 'tweakpane';

export default class BoatThreeActor extends ThreeActorBase {
    private static readonly _SIZE: Vector3 = new Vector3(1.2, 0.6, 3);
    private static readonly _DEFAULT_MATERIAL_OPTIONS: MeshStandardMaterialParameters = {
        color: 0xd8d8d8,
        roughness: 0.6,
    };

    private readonly _geometry: BoxGeometry;
    private readonly _material: MeshStandardMaterial;
    private readonly _mesh: Mesh;
    private readonly _motionBehavior: BoatMotionThreeBehavior;
    private readonly _hullBlinkBehavior: HullBlinkThreeBehavior;

    constructor() {
        super();
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
        this._motionBehavior = this._generateMotionBehavior();
        this._hullBlinkBehavior = this._generateHullBlinkBehavior();
    }

    private _generateGeometry(): BoxGeometry {
        const { x, y, z } = BoatThreeActor._SIZE;
        return new BoxGeometry(x, y, z);
    }

    private _generateMaterial(): MeshStandardMaterial {
        return new MeshStandardMaterial(BoatThreeActor._DEFAULT_MATERIAL_OPTIONS);
    }

    private _generateMesh(): Mesh {
        const mesh = new Mesh(this._geometry, this._material);
        mesh.position.y = BoatThreeActor._SIZE.y / 2;
        this.add(mesh);
        return mesh;
    }

    private _generateMotionBehavior(): BoatMotionThreeBehavior {
        return this._addBehavior(new BoatMotionThreeBehavior(this));
    }

    private _generateHullBlinkBehavior(): HullBlinkThreeBehavior {
        return this._addBehavior(new HullBlinkThreeBehavior(this._mesh));
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const boatFolder = folder.addFolder({ title: 'Boat', expanded: false });
        super.setupDebug(boatFolder);
    }
}

import WaterThreeMaterial from '@/materials/threes/waters/WaterThreeMaterial';
import TickerManager from '@/managers/TickerManager';
import BoatModel from '@/models/BoatModel';
import type Waves from '@/tools/Waves';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { Mesh, PlaneGeometry } from 'three';
import type { FolderApi } from 'tweakpane';

export default class WaterThreeActor extends ThreeActorBase {
    private static readonly _SIZE: number = 200;
    private static readonly _SEGMENTS: number = 150;
    private static readonly _CELL_SIZE: number = WaterThreeActor._SIZE / WaterThreeActor._SEGMENTS;

    private readonly _waves: Waves;
    private readonly _geometry: PlaneGeometry;
    private readonly _material: WaterThreeMaterial;
    private readonly _mesh: Mesh;

    constructor(waves: Waves) {
        super();
        this._waves = waves;
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private _generateGeometry(): PlaneGeometry {
        const geometry = new PlaneGeometry(
            WaterThreeActor._SIZE,
            WaterThreeActor._SIZE,
            WaterThreeActor._SEGMENTS,
            WaterThreeActor._SEGMENTS
        );
        geometry.rotateX(-Math.PI / 2);
        return geometry;
    }

    private _generateMaterial(): WaterThreeMaterial {
        return new WaterThreeMaterial(this._waves);
    }

    private _generateMesh(): Mesh {
        const mesh = new Mesh(this._geometry, this._material);
        mesh.frustumCulled = false;
        this.add(mesh);
        return mesh;
    }

    public override update(dt: number): void {
        super.update(dt);
        this._waves.update(TickerManager.elapsedTime);
        const cellSize = WaterThreeActor._CELL_SIZE;
        this._mesh.position.set(
            Math.round(BoatModel.x / cellSize) * cellSize,
            0,
            Math.round(BoatModel.z / cellSize) * cellSize
        );
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const waterFolder = folder.addFolder({ title: 'Water', expanded: false });
        super.setupDebug(waterFolder);
        waterFolder.addBinding(this._material, 'color', { color: { type: 'float' } });
        waterFolder.addBinding(this._material, 'roughness', { min: 0, max: 1, step: 0.01 });
        waterFolder.addBinding(this._material, 'wireframe');
        this._waves.setupDebug(waterFolder);
    }
}

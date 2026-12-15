import WaterThreeMaterial from '@/materials/threes/waters/WaterThreeMaterial';
import TickerManager from '@/managers/TickerManager';
import BoatModel from '@/models/BoatModel';
import StormModel from '@/models/StormModel';
import type LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import type Waves from '@/tools/Waves';
import NoiseTextureUtils from '@/utils/NoiseTextureUtils';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { Mesh, PlaneGeometry, type CanvasTexture } from 'three';
import type { FolderApi } from 'tweakpane';

export default class WaterThreeActor extends ThreeActorBase {
    private static readonly _SIZE: number = 200;
    private static readonly _SEGMENTS: number = 150;
    private static readonly _CELL_SIZE: number = WaterThreeActor._SIZE / WaterThreeActor._SEGMENTS;
    private static readonly _TEXTURE_SIZE: number = 256;
    private static readonly _TEXTURE_NOISE_SCALE: number = 8;
    private static readonly _TEXTURE_SEED: number = 1;

    private readonly _waves: Waves;
    private readonly _lantern: LanternThreeShader;
    private readonly _geometry: PlaneGeometry;
    private readonly _texture: CanvasTexture;
    private readonly _material: WaterThreeMaterial;
    private readonly _mesh: Mesh;

    constructor(waves: Waves, lantern: LanternThreeShader) {
        super();
        this._waves = waves;
        this._lantern = lantern;
        this._geometry = this._generateGeometry();
        this._texture = this._generateTexture();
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

    private _generateTexture(): CanvasTexture {
        return NoiseTextureUtils.CreateStreaks(
            WaterThreeActor._TEXTURE_SIZE,
            WaterThreeActor._TEXTURE_NOISE_SCALE,
            WaterThreeActor._TEXTURE_SEED
        );
    }

    private _generateMaterial(): WaterThreeMaterial {
        return new WaterThreeMaterial(this._waves, this._texture, this._lantern);
    }

    private _generateMesh(): Mesh {
        const mesh = new Mesh(this._geometry, this._material);
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        this.add(mesh);
        return mesh;
    }

    public override update(dt: number): void {
        super.update(dt);
        this._waves.update(TickerManager.elapsedTime, StormModel.swell);
        const cellSize = WaterThreeActor._CELL_SIZE;
        this._mesh.position.set(
            Math.round(BoatModel.x / cellSize) * cellSize,
            0,
            Math.round(BoatModel.z / cellSize) * cellSize
        );
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._texture.dispose();
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const waterFolder = folder.addFolder({ title: 'Water', expanded: false });
        super.setupDebug(waterFolder);
        waterFolder.addBinding(this._material, 'waterColor', { color: { type: 'float' } });
        waterFolder.addBinding(this._material, 'roughness', { min: 0, max: 1, step: 0.01 });
        waterFolder.addBinding(this._material, 'wireframe');
        this._waves.setupDebug(waterFolder);
    }
}

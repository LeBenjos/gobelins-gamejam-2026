import WaterThreeMaterial from '@/materials/threes/waters/WaterThreeMaterial';
import TickerManager from '@/managers/TickerManager';
import ViewpointModel from '@/models/ViewpointModel';
import LevelModel from '@/models/LevelModel';
import LighthouseModel from '@/models/LighthouseModel';
import StormModel from '@/models/StormModel';
import type HornThreeShader from '@/shaders/threes/HornThreeShader';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type GhostLightsThreeShader from '@/shaders/threes/GhostLightsThreeShader';
import type LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import RainRipplesThreeShader from '@/shaders/threes/RainRipplesThreeShader';
import type Waves from '@/tools/Waves';
import NoiseTextureUtils from '@/utils/NoiseTextureUtils';
import OceanSpectrumUtils, { type OceanBand } from '@/utils/OceanSpectrumUtils';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { Mesh, PlaneGeometry, type CanvasTexture } from 'three';
import type { FolderApi } from 'tweakpane';

export default class WaterThreeActor extends ThreeActorBase {
    private static readonly _SIZE: number = 70;
    private static readonly _SEGMENTS: number = 128;
    private static readonly _FORWARD_OFFSET: number = 27;
    private static readonly _CELL_SIZE: number = WaterThreeActor._SIZE / WaterThreeActor._SEGMENTS;
    private static readonly _TEXTURE_SIZE: number = 256;
    private static readonly _TEXTURE_NOISE_SCALE: number = 8;
    private static readonly _TEXTURE_SEED: number = 1;
    private static readonly _SPECTRUM_TEXTURE_SIZE: number = 256;

    private readonly _waves: Waves;
    private readonly _lantern: LanternThreeShader;
    private readonly _ghostLights: GhostLightsThreeShader;
    private readonly _lampBeam: LampBeamThreeShader;
    private readonly _horn: HornThreeShader;
    private readonly _geometry: PlaneGeometry;
    private readonly _texture: CanvasTexture;
    private readonly _bands: OceanBand[];
    private readonly _rainRipples: RainRipplesThreeShader;
    private _windSeed = Number.NaN;
    private readonly _material: WaterThreeMaterial;
    private readonly _mesh: Mesh;

    constructor(
        waves: Waves,
        lantern: LanternThreeShader,
        ghostLights: GhostLightsThreeShader,
        lampBeam: LampBeamThreeShader,
        horn: HornThreeShader
    ) {
        super();
        this._waves = waves;
        this._lantern = lantern;
        this._ghostLights = ghostLights;
        this._lampBeam = lampBeam;
        this._horn = horn;
        this._geometry = this._generateGeometry();
        this._texture = this._generateTexture();
        this._bands = this._generateBands();
        this._rainRipples = this._generateRainRipples();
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

    private _generateBands(): OceanBand[] {
        return OceanSpectrumUtils.CreateBands(WaterThreeActor._SPECTRUM_TEXTURE_SIZE);
    }

    private _generateRainRipples(): RainRipplesThreeShader {
        return new RainRipplesThreeShader(this._waves.timeNode);
    }

    private _generateMaterial(): WaterThreeMaterial {
        return new WaterThreeMaterial(
            this._waves,
            this._texture,
            this._bands,
            this._lantern,
            this._ghostLights,
            this._lampBeam,
            this._horn,
            this._rainRipples,
            WaterThreeActor._SIZE
        );
    }

    private _generateMesh(): Mesh {
        const mesh = new Mesh(this._geometry, this._material);
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        this.add(mesh);
        return mesh;
    }

    private _updateWind(): void {
        if (LevelModel.seed === this._windSeed) return;
        this._windSeed = LevelModel.seed;
        this._waves.setWindAngle(
            Math.atan2(LevelModel.startX - LighthouseModel.x, LevelModel.startZ - LighthouseModel.z)
        );
    }

    public override update(dt: number): void {
        super.update(dt);
        this._updateWind();
        this._waves.update(TickerManager.elapsedTime, StormModel.swell);
        this._rainRipples.update();
        const cellSize = WaterThreeActor._CELL_SIZE;
        const centerX = ViewpointModel.x + Math.sin(ViewpointModel.heading) * WaterThreeActor._FORWARD_OFFSET;
        const centerZ = ViewpointModel.z + Math.cos(ViewpointModel.heading) * WaterThreeActor._FORWARD_OFFSET;
        this._mesh.position.set(
            Math.round(centerX / cellSize) * cellSize,
            0,
            Math.round(centerZ / cellSize) * cellSize
        );
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._texture.dispose();
        for (const band of this._bands) band.texture.dispose();
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const waterFolder = folder.addFolder({ title: 'Water', expanded: false });
        super.setupDebug(waterFolder);
        waterFolder.addBinding(this._material, 'deepColor', { color: { type: 'float' } });
        waterFolder.addBinding(this._material, 'scatterColor', { color: { type: 'float' } });
        waterFolder.addBinding(this._material, 'foamColor', { color: { type: 'float' } });
        waterFolder.addBinding(this._material.foamThreshold, 'value', {
            label: 'foamThreshold',
            min: 0,
            max: 1,
            step: 0.01,
        });
        waterFolder.addBinding(this._material.rippleStrength, 'value', {
            label: 'rippleStrength',
            min: 0,
            max: 3,
            step: 0.01,
        });
        waterFolder.addBinding(this._material.rippleSpeed, 'value', {
            label: 'rippleSpeed',
            min: 0,
            max: 2,
            step: 0.01,
        });
        waterFolder.addBinding(this._material, 'roughness', { min: 0, max: 1, step: 0.01 });
        waterFolder.addBinding(this._material.farRoughness, 'value', {
            label: 'farRoughness',
            min: 0,
            max: 1,
            step: 0.01,
        });
        waterFolder.addBinding(this._material.scatter, 'value', { label: 'scatter', min: 0, max: 1, step: 0.01 });
        waterFolder.addBinding(this._material.lanternScatter, 'value', {
            label: 'lanternScatter',
            min: 0,
            max: 0.5,
            step: 0.005,
        });
        waterFolder.addBinding(this._material.mistLobe, 'value', { label: 'mistLobe', min: 0, max: 10, step: 0.05 });
        waterFolder.addBinding(this._material.streakLobe, 'value', {
            label: 'streakLobe',
            min: 0,
            max: 10,
            step: 0.05,
        });
        waterFolder.addBinding(this._material.lanternLobe, 'value', {
            label: 'lanternLobe',
            min: 0,
            max: 2,
            step: 0.01,
        });
        waterFolder.addBinding(this._material, 'wireframe');
        this._rainRipples.setupDebug(waterFolder);
        this._waves.setupDebug(waterFolder);
    }
}

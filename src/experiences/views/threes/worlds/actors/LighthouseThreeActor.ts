import SpatialSoundThreeBehavior from '@/behaviors/threes/SpatialSoundThreeBehavior';
import { SoundId } from '@/constants/SoundId';
import LighthouseModel from '@/models/LighthouseModel';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import {
    CylinderGeometry,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    type MeshStandardMaterialParameters,
} from 'three';
import type { FolderApi } from 'tweakpane';

export default class LighthouseThreeActor extends ThreeActorBase {
    private static readonly _TOWER_RADIUS: number = 4;
    private static readonly _TOWER_TOP_RATIO: number = 0.7;
    private static readonly _TOWER_HEIGHT: number = 25;
    private static readonly _TOWER_SINK: number = 1;
    private static readonly _LANTERN_RADIUS: number = 1.8;
    private static readonly _LANTERN_HEIGHT: number = 2.5;
    private static readonly _RADIAL_SEGMENTS: number = 24;
    private static readonly _LANTERN_COLOR: number = 0xff3020;
    private static readonly _DEFAULT_TOWER_MATERIAL_OPTIONS: MeshStandardMaterialParameters = {
        color: 0x8a8a8a,
        roughness: 0.9,
    };

    private readonly _towerGeometry: CylinderGeometry;
    private readonly _towerMaterial: MeshStandardMaterial;
    private readonly _tower: Mesh;
    private readonly _lanternGeometry: CylinderGeometry;
    private readonly _lanternMaterial: MeshBasicMaterial;
    private readonly _lantern: Mesh;
    private readonly _beaconSoundBehavior: SpatialSoundThreeBehavior;

    constructor() {
        super();
        this._towerGeometry = this._generateTowerGeometry();
        this._towerMaterial = this._generateTowerMaterial();
        this._tower = this._generateTower();
        this._lanternGeometry = this._generateLanternGeometry();
        this._lanternMaterial = this._generateLanternMaterial();
        this._lantern = this._generateLantern();
        this._beaconSoundBehavior = this._addBehavior(new SpatialSoundThreeBehavior(this, SoundId.LIGHTHOUSE_BEACON));
        this.position.set(LighthouseModel.x, 0, LighthouseModel.z);
    }

    private _generateTowerGeometry(): CylinderGeometry {
        const geometry = new CylinderGeometry(
            LighthouseThreeActor._TOWER_RADIUS * LighthouseThreeActor._TOWER_TOP_RATIO,
            LighthouseThreeActor._TOWER_RADIUS,
            LighthouseThreeActor._TOWER_HEIGHT,
            LighthouseThreeActor._RADIAL_SEGMENTS
        );
        geometry.translate(0, LighthouseThreeActor._TOWER_HEIGHT / 2 - LighthouseThreeActor._TOWER_SINK, 0);
        return geometry;
    }

    private _generateTowerMaterial(): MeshStandardMaterial {
        return new MeshStandardMaterial(LighthouseThreeActor._DEFAULT_TOWER_MATERIAL_OPTIONS);
    }

    private _generateTower(): Mesh {
        const tower = new Mesh(this._towerGeometry, this._towerMaterial);
        this.add(tower);
        return tower;
    }

    private _generateLanternGeometry(): CylinderGeometry {
        const geometry = new CylinderGeometry(
            LighthouseThreeActor._LANTERN_RADIUS,
            LighthouseThreeActor._LANTERN_RADIUS,
            LighthouseThreeActor._LANTERN_HEIGHT,
            LighthouseThreeActor._RADIAL_SEGMENTS
        );
        geometry.translate(
            0,
            LighthouseThreeActor._TOWER_HEIGHT -
                LighthouseThreeActor._TOWER_SINK +
                LighthouseThreeActor._LANTERN_HEIGHT / 2,
            0
        );
        return geometry;
    }

    private _generateLanternMaterial(): MeshBasicMaterial {
        return new MeshBasicMaterial({ color: LighthouseThreeActor._LANTERN_COLOR });
    }

    private _generateLantern(): Mesh {
        const lantern = new Mesh(this._lanternGeometry, this._lanternMaterial);
        this.add(lantern);
        return lantern;
    }

    public override setupDebug(folder: FolderApi): void {
        const lighthouseFolder = folder.addFolder({ title: 'Lighthouse', expanded: false });
        super.setupDebug(lighthouseFolder);
    }

    public override dispose(): void {
        this._towerGeometry.dispose();
        this._towerMaterial.dispose();
        this._lanternGeometry.dispose();
        this._lanternMaterial.dispose();
        super.dispose();
    }
}

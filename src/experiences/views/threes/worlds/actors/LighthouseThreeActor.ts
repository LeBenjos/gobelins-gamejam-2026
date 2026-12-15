import SpatialSoundThreeBehavior from '@/behaviors/threes/SpatialSoundThreeBehavior';
import { SoundId } from '@/constants/SoundId';
import SpinThreeBehavior from '@/behaviors/threes/SpinThreeBehavior';
import BeamThreeMaterial, { type BeamThreeMaterialParameters } from '@/materials/threes/beams/BeamThreeMaterial';
import BoatModel from '@/models/BoatModel';
import LighthouseModel from '@/models/LighthouseModel';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import {
    AdditiveBlending,
    CanvasTexture,
    ConeGeometry,
    CylinderGeometry,
    Group,
    MathUtils,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    SRGBColorSpace,
    Sprite,
    SpriteMaterial,
    type MeshStandardMaterialParameters,
} from 'three';
import { positionWorld } from 'three/tsl';
import type { FolderApi } from 'tweakpane';

interface BeamParams {
    length: number;
    halfAngle: number;
    tilt: number;
}

export default class LighthouseThreeActor extends ThreeActorBase {
    private static readonly _TOWER_RADIUS: number = 4;
    private static readonly _TOWER_TOP_RATIO: number = 0.7;
    private static readonly _TOWER_SINK: number = 1;
    private static readonly _LANTERN_RADIUS: number = 1.8;
    private static readonly _LANTERN_HEIGHT: number = 2.5;
    private static readonly _RADIAL_SEGMENTS: number = 24;
    private static readonly _LIGHT_COLOR: number = 0xff3020;
    private static readonly _HALO_TEXTURE_SIZE: number = 64;
    private static readonly _HALO_GRADIENT_STOPS: readonly [number, string][] = [
        [0, 'rgba(255, 255, 255, 1)'],
        [0.15, 'rgba(255, 255, 255, 0.5)'],
        [0.4, 'rgba(255, 255, 255, 0.15)'],
        [1, 'rgba(255, 255, 255, 0)'],
    ];
    private static readonly _DEFAULT_HALO_SIZE: number = 0.08;
    private static readonly _BEAM_COUNT: number = 2;
    private static readonly _BEAM_RADIAL_SEGMENTS: number = 32;
    private static readonly _BEAM_TURN_DURATION: number = 8;
    private static readonly _BEAM_MIST_SCALE: number = 0.02;
    private static readonly _BEAM_MATERIAL_PARAMETERS: BeamThreeMaterialParameters = {
        color: LighthouseThreeActor._LIGHT_COLOR,
        intensity: 0.3,
        lengthFalloff: 1.5,
        edgeFalloff: 1.5,
        coreFalloff: 12,
        coreStrength: 3,
        mist: 1,
        softDistance: 0,
        fog: false,
    };
    private static readonly _DEFAULT_BEAM_PARAMS: BeamParams = {
        length: 1600,
        halfAngle: 3,
        tilt: -1.5,
    };
    private static readonly _DEFAULT_TOWER_MATERIAL_OPTIONS: MeshStandardMaterialParameters = {
        color: 0x8a8a8a,
        roughness: 0.9,
    };

    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _towerGeometry: CylinderGeometry;
    private readonly _towerMaterial: MeshStandardMaterial;
    private readonly _tower: Mesh;
    private readonly _lanternGeometry: CylinderGeometry;
    private readonly _lanternMaterial: MeshBasicMaterial;
    private readonly _lantern: Mesh;
    private readonly _beaconSoundBehavior: SpatialSoundThreeBehavior;
    private readonly _haloTexture: CanvasTexture;
    private readonly _haloMaterial: SpriteMaterial;
    private readonly _halo: Sprite;
    private readonly _beamParams: BeamParams = { ...LighthouseThreeActor._DEFAULT_BEAM_PARAMS };
    private readonly _beamGeometry: ConeGeometry;
    private readonly _beamMaterial: BeamThreeMaterial;
    private readonly _beamPivot: Group;
    private readonly _beams: Mesh[];
    private readonly _beamSpinBehavior: SpinThreeBehavior;

    constructor(noisyFog: NoisyFogThreeShader) {
        super();
        this._noisyFog = noisyFog;
        this._towerGeometry = this._generateTowerGeometry();
        this._towerMaterial = this._generateTowerMaterial();
        this._tower = this._generateTower();
        this._lanternGeometry = this._generateLanternGeometry();
        this._lanternMaterial = this._generateLanternMaterial();
        this._lantern = this._generateLantern();
        this._beaconSoundBehavior = this._addBehavior(new SpatialSoundThreeBehavior(this, SoundId.LIGHTHOUSE_BEACON));
        this._haloTexture = this._generateHaloTexture();
        this._haloMaterial = this._generateHaloMaterial();
        this._halo = this._generateHalo();
        this._beamGeometry = this._generateBeamGeometry();
        this._beamMaterial = this._generateBeamMaterial();
        this._beamPivot = this._generateBeamPivot();
        this._beams = this._generateBeams();
        this._beamSpinBehavior = this._generateBeamSpinBehavior();
        this.position.set(LighthouseModel.x, 0, LighthouseModel.z);
    }

    private _generateTowerGeometry(): CylinderGeometry {
        const height =
            LighthouseModel.lightHeight - LighthouseThreeActor._LANTERN_HEIGHT / 2 + LighthouseThreeActor._TOWER_SINK;
        const geometry = new CylinderGeometry(
            LighthouseThreeActor._TOWER_RADIUS * LighthouseThreeActor._TOWER_TOP_RATIO,
            LighthouseThreeActor._TOWER_RADIUS,
            height,
            LighthouseThreeActor._RADIAL_SEGMENTS
        );
        geometry.translate(0, height / 2 - LighthouseThreeActor._TOWER_SINK, 0);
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
        geometry.translate(0, LighthouseModel.lightHeight, 0);
        return geometry;
    }

    private _generateLanternMaterial(): MeshBasicMaterial {
        return new MeshBasicMaterial({ color: LighthouseThreeActor._LIGHT_COLOR, fog: false });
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
  
    private _generateHaloTexture(): CanvasTexture {
        const size = LighthouseThreeActor._HALO_TEXTURE_SIZE;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('[LighthouseThreeActor]: no 2D context to draw the halo');
        const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        for (const [offset, color] of LighthouseThreeActor._HALO_GRADIENT_STOPS) gradient.addColorStop(offset, color);
        context.fillStyle = gradient;
        context.fillRect(0, 0, size, size);
        const texture = new CanvasTexture(canvas);
        texture.colorSpace = SRGBColorSpace;
        return texture;
    }

    private _generateHaloMaterial(): SpriteMaterial {
        return new SpriteMaterial({
            map: this._haloTexture,
            color: LighthouseThreeActor._LIGHT_COLOR,
            blending: AdditiveBlending,
            depthWrite: false,
            sizeAttenuation: false,
            fog: false,
        });
    }

    private _generateHalo(): Sprite {
        const halo = new Sprite(this._haloMaterial);
        halo.position.y = LighthouseModel.lightHeight;
        halo.scale.setScalar(LighthouseThreeActor._DEFAULT_HALO_SIZE);
        this.add(halo);
        return halo;
    }

    private _generateBeamGeometry(): ConeGeometry {
        return BeamThreeMaterial.CreateGeometry(LighthouseThreeActor._BEAM_RADIAL_SEGMENTS);
    }

    private _generateBeamMaterial(): BeamThreeMaterial {
        const mistNoise = this._noisyFog.getDriftingNoiseNode(positionWorld.mul(LighthouseThreeActor._BEAM_MIST_SCALE));
        return new BeamThreeMaterial(LighthouseThreeActor._BEAM_MATERIAL_PARAMETERS, mistNoise);
    }

    private _generateBeamPivot(): Group {
        const pivot = new Group();
        pivot.position.y = LighthouseModel.lightHeight;
        this.add(pivot);
        return pivot;
    }

    private _generateBeams(): Mesh[] {
        const beams: Mesh[] = [];
        for (let index = 0; index < LighthouseThreeActor._BEAM_COUNT; index++) {
            const beam = new Mesh(this._beamGeometry, this._beamMaterial);
            beam.rotation.order = 'YXZ';
            beam.rotation.y = (index / LighthouseThreeActor._BEAM_COUNT) * Math.PI * 2;
            this._beamPivot.add(beam);
            beams.push(beam);
        }
        this._applyBeamParams(beams);
        return beams;
    }

    private _generateBeamSpinBehavior(): SpinThreeBehavior {
        return this._addBehavior(new SpinThreeBehavior(this._beamPivot, LighthouseThreeActor._BEAM_TURN_DURATION));
    }

    private _applyBeamParams(beams: Mesh[]): void {
        const { length, halfAngle, tilt } = this._beamParams;
        const radius = Math.tan(halfAngle * MathUtils.DEG2RAD) * length;
        for (const beam of beams) {
            beam.rotation.x = tilt * MathUtils.DEG2RAD;
            beam.scale.set(radius, radius, length);
        }
    }

    private _placeHaloTowardBoat(): void {
        const deltaX = BoatModel.x - LighthouseModel.x;
        const deltaZ = BoatModel.z - LighthouseModel.z;
        const distance = Math.hypot(deltaX, deltaZ);
        const offset = distance > 0 ? LighthouseThreeActor._TOWER_RADIUS / distance : 0;
        this._halo.position.set(deltaX * offset, LighthouseModel.lightHeight, deltaZ * offset);
    }

    public override update(dt: number): void {
        super.update(dt);
        this._placeHaloTowardBoat();
    }

    public override dispose(): void {
        this._towerGeometry.dispose();
        this._towerMaterial.dispose();
        this._lanternGeometry.dispose();
        this._lanternMaterial.dispose();
        this._haloTexture.dispose();
        this._haloMaterial.dispose();
        this._beamGeometry.dispose();
        this._beamMaterial.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const lighthouseFolder = folder.addFolder({ title: 'Lighthouse', expanded: false });
        super.setupDebug(lighthouseFolder);
        lighthouseFolder
            .addBinding({ haloSize: this._halo.scale.x }, 'haloSize', { min: 0.01, max: 0.3, step: 0.005 })
            .on('change', (event) => this._halo.scale.setScalar(event.value));
        const beamFolder = lighthouseFolder.addFolder({ title: 'Beams', expanded: false });
        beamFolder.addBinding(this._beamParams, 'length', { min: 100, max: 3000, step: 10 });
        beamFolder.addBinding(this._beamParams, 'halfAngle', { min: 0.2, max: 10, step: 0.1 });
        beamFolder.addBinding(this._beamParams, 'tilt', { min: -10, max: 10, step: 0.1 });
        beamFolder.on('change', () => this._applyBeamParams(this._beams));
        beamFolder.addBinding(this._beamMaterial.intensity, 'value', {
            label: 'intensity',
            min: 0,
            max: 2,
            step: 0.01,
        });
        beamFolder.addBinding(this._beamMaterial.lengthFalloff, 'value', {
            label: 'lengthFalloff',
            min: 0.05,
            max: 4,
            step: 0.05,
        });
        beamFolder.addBinding(this._beamMaterial.edgeFalloff, 'value', {
            label: 'edgeFalloff',
            min: 0.1,
            max: 8,
            step: 0.1,
        });
        beamFolder.addBinding(this._beamMaterial.coreFalloff, 'value', {
            label: 'coreFalloff',
            min: 1,
            max: 40,
            step: 0.5,
        });
        beamFolder.addBinding(this._beamMaterial.coreStrength, 'value', {
            label: 'coreStrength',
            min: 0,
            max: 10,
            step: 0.1,
        });
        beamFolder.addBinding(this._beamMaterial.mist, 'value', { label: 'mist', min: 0, max: 1, step: 0.01 });
    }
}

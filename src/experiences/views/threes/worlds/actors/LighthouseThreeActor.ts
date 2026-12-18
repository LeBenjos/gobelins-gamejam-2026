import SpinThreeBehavior from '@/behaviors/threes/SpinThreeBehavior';
import { AssetId } from '@/constants/AssetId';
import { DebugSectionId } from '@/constants/DebugSectionId';
import { Object3DId } from '@/constants/Object3DId';
import { ZoneId } from '@/constants/ZoneId';
import DebugManager from '@/managers/DebugManager';
import BeamThreeMaterial, { type BeamThreeMaterialParameters } from '@/materials/threes/beams/BeamThreeMaterial';
import ToonThreeMaterial, { type ToonThreeMaterialParameters } from '@/materials/threes/toons/ToonThreeMaterial';
import GameModel from '@/models/GameModel';
import LighthouseModel from '@/models/LighthouseModel';
import ZoneModel from '@/models/ZoneModel';
import LighthouseLightThreeShader from '@/shaders/threes/LighthouseLightThreeShader';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import type SheenThreeShader from '@/shaders/threes/SheenThreeShader';
import ThreeGltfActorBase from '@/views/threes/bases/actors/ThreeGltfActorBase';
import {
    AdditiveBlending,
    CanvasTexture,
    Color,
    ConeGeometry,
    Group,
    MathUtils,
    Mesh,
    MeshBasicMaterial,
    SRGBColorSpace,
    Sprite,
} from 'three';
import {
    cameraPosition,
    diffuseColor,
    modelPosition,
    normalWorld,
    output,
    positionWorld,
    uniform,
    vec4,
} from 'three/tsl';
import { SpriteNodeMaterial, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface BeamParams {
    length: number;
    halfAngle: number;
    tilt: number;
    intensity: number;
    coreStrength: number;
}

interface FogZoneParams {
    beamVisibility: number;
    beamCoreVisibility: number;
    haloVisibility: number;
}

export default class LighthouseThreeActor extends ThreeGltfActorBase {
    private static readonly _DEFAULT_HALO_OFFSET: number = 98;
    private static readonly _DEFAULT_HALO_MAX_CAMERA_SHARE: number = 1;
    private static readonly _STORM_LIGHT_COLOR: number = 0x7c2727;
    private static readonly _LIT_LIGHT_COLOR: number = 0xb4b4b4;
    private static readonly _HALO_TEXTURE_SIZE: number = 64;
    private static readonly _HALO_GRADIENT_STOPS: readonly [number, string][] = [
        [0, 'rgba(255, 255, 255, 1)'],
        [0.15, 'rgba(255, 255, 255, 0.5)'],
        [0.4, 'rgba(255, 255, 255, 0.15)'],
        [1, 'rgba(255, 255, 255, 0)'],
    ];
    private static readonly _DEFAULT_HALO_SIZE: number = 0.055;
    private static readonly _BEAM_COUNT: number = 2;
    private static readonly _BEAM_RADIAL_SEGMENTS: number = 32;
    private static readonly _BEAM_TURN_DURATION: number = 8;
    private static readonly _DEFAULT_BEAM_MIST_SCALE: number = 0.02;
    private static readonly _DEFAULT_BEAM_PARAMS: BeamParams = {
        length: 1600,
        halfAngle: 2,
        tilt: -1.5,
        intensity: 0.35,
        coreStrength: 2,
    };
    private static readonly _BEAM_MATERIAL_PARAMETERS: BeamThreeMaterialParameters = {
        color: LighthouseThreeActor._STORM_LIGHT_COLOR,
        intensity: LighthouseThreeActor._DEFAULT_BEAM_PARAMS.intensity,
        lengthFalloff: 3,
        edgeFalloff: 3,
        coreFalloff: 20,
        coreStrength: LighthouseThreeActor._DEFAULT_BEAM_PARAMS.coreStrength,
        mist: 1,
        softDistance: 0,
        fog: false,
    };
    private static readonly _DEFAULT_FOG_ZONE_PARAMS: FogZoneParams = {
        beamVisibility: 1,
        beamCoreVisibility: 1,
        haloVisibility: 1,
    };
    private static readonly _DEFAULT_TOWER_MATERIAL_PARAMETERS: ToonThreeMaterialParameters = {
        color: 0x1a1a1a,
        shadowShade: 0.08,
        midShade: 0.4,
        midThreshold: 0,
        litThreshold: 0.5,
        lightBands: 2,
    };
    private static readonly _DEFAULT_ROCK_MATERIAL_PARAMETERS: ToonThreeMaterialParameters = {
        ...LighthouseThreeActor._DEFAULT_TOWER_MATERIAL_PARAMETERS,
        color: 0x0a0a0a,
    };

    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _sheen: SheenThreeShader;
    private readonly _light: LighthouseLightThreeShader;
    private readonly _towerMaterial: ToonThreeMaterial;
    private readonly _tower: Mesh;
    private readonly _rockMaterial: ToonThreeMaterial;
    private readonly _rock: Mesh;
    private readonly _projectorMaterial: MeshBasicMaterial;
    private readonly _projector: Mesh;
    private readonly _haloTexture: CanvasTexture;
    private readonly _haloSize: UniformNode<'float', number>;
    private readonly _haloOffset: UniformNode<'float', number>;
    private readonly _haloMaxCameraShare: UniformNode<'float', number>;
    private readonly _beamMistScale: UniformNode<'float', number>;
    private readonly _stormLightColor: Color = new Color(LighthouseThreeActor._STORM_LIGHT_COLOR);
    private readonly _litLightColor: Color = new Color(LighthouseThreeActor._LIT_LIGHT_COLOR);
    private readonly _lightColor: Color = new Color(LighthouseThreeActor._STORM_LIGHT_COLOR);
    private readonly _haloMaterial: SpriteNodeMaterial;
    private readonly _halo: Sprite;
    private readonly _fogZoneParams: FogZoneParams = { ...LighthouseThreeActor._DEFAULT_FOG_ZONE_PARAMS };
    private readonly _beamParams: BeamParams = { ...LighthouseThreeActor._DEFAULT_BEAM_PARAMS };
    private readonly _beamGeometry: ConeGeometry;
    private readonly _beamMaterial: BeamThreeMaterial;
    private readonly _beamPivot: Group;
    private readonly _beams: Mesh[];
    private readonly _beamSpinBehavior: SpinThreeBehavior;
    private _litWeight = 0;
    private _power = 1;

    constructor(noisyFog: NoisyFogThreeShader, sheen: SheenThreeShader) {
        super(AssetId.THREE_GLTF_LIGHTHOUSE);
        this._noisyFog = noisyFog;
        this._sheen = sheen;
        this._light = this._generateLight();
        this._towerMaterial = this._generateTowerMaterial();
        this._tower = this._generateTower();
        this._rockMaterial = this._generateRockMaterial();
        this._rock = this._generateRock();
        this._projectorMaterial = this._generateProjectorMaterial();
        this._projector = this._generateProjector();
        this._fitToLightHeight();
        this._beamGeometry = this._generateBeamGeometry();
        this._beamMistScale = uniform(LighthouseThreeActor._DEFAULT_BEAM_MIST_SCALE);
        this._beamMaterial = this._generateBeamMaterial();
        this._beamPivot = this._generateBeamPivot();
        this._haloTexture = this._generateHaloTexture();
        this._haloSize = uniform(LighthouseThreeActor._DEFAULT_HALO_SIZE);
        this._haloOffset = uniform(LighthouseThreeActor._DEFAULT_HALO_OFFSET);
        this._haloMaxCameraShare = uniform(LighthouseThreeActor._DEFAULT_HALO_MAX_CAMERA_SHARE);
        this._haloMaterial = this._generateHaloMaterial();
        this._halo = this._generateHalo();
        this._beams = this._generateBeams();
        this._beamSpinBehavior = this._generateBeamSpinBehavior();
        this.position.set(LighthouseModel.x, 0, LighthouseModel.z);
        this._light.setPosition(this._beamPivot.position.clone().add(this.position));
        this._noisyFog.setGlowCenter(this._beamPivot.position.clone().add(this.position));
    }

    public override init(): void {
        this.reset();
        super.init();
        this._applyLightColor();
    }

    public override reset(): void {
        super.reset();
        this._setBeamsVisible(true);
        this._halo.visible = true;
    }

    private _applyLightColor(): void {
        this._litWeight = GameModel.lighthouseLitWeight;
        this._power = GameModel.lighthousePower;
        const color = this._lightColor.lerpColors(this._stormLightColor, this._litLightColor, this._litWeight);
        this._light.color.copy(color).multiplyScalar(this._power);
        this._projectorMaterial.color.copy(color).multiplyScalar(this._power);
        this._haloMaterial.color.copy(color);
        this._beamMaterial.beamColor.copy(color);
    }

    private _generateLight(): LighthouseLightThreeShader {
        return new LighthouseLightThreeShader(LighthouseThreeActor._STORM_LIGHT_COLOR);
    }

    private _generateTowerMaterial(): ToonThreeMaterial {
        const material = new ToonThreeMaterial(LighthouseThreeActor._DEFAULT_TOWER_MATERIAL_PARAMETERS);
        const light = material.getBandedLightNode(this._light.getLightNode(positionWorld, normalWorld));
        const lit = diffuseColor.rgb.mul(light).mul(this._light.intensity);
        const glow = lit
            .add(this._light.getRimNode(positionWorld, normalWorld))
            .add(this._sheen.getSheenNode(positionWorld))
            .mul(this._light.getRevealNode());
        material.outputNode = vec4(output.rgb.add(glow), output.a);
        return material;
    }

    private _generateTower(): Mesh {
        const tower = this._getObjectByName<Mesh>(Object3DId.LIGHTHOUSE_TOWER, Mesh);
        tower.material = this._towerMaterial;
        return tower;
    }

    private _generateRockMaterial(): ToonThreeMaterial {
        const material = new ToonThreeMaterial(LighthouseThreeActor._DEFAULT_ROCK_MATERIAL_PARAMETERS);
        const sheen = this._sheen.getSheenNode(positionWorld).mul(this._light.getRevealNode());
        material.outputNode = vec4(output.rgb.add(sheen), output.a);
        return material;
    }

    private _generateRock(): Mesh {
        const rock = this._getObjectByName<Mesh>(Object3DId.LIGHTHOUSE_ROCK, Mesh);
        rock.material = this._rockMaterial;
        return rock;
    }

    private _generateProjectorMaterial(): MeshBasicMaterial {
        return new MeshBasicMaterial({ color: LighthouseThreeActor._STORM_LIGHT_COLOR, fog: false });
    }

    private _generateProjector(): Mesh {
        const projector = this._getObjectByName<Mesh>(Object3DId.LIGHTHOUSE_PROJECTOR, Mesh);
        projector.material = this._projectorMaterial;
        return projector;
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

    private _generateHaloMaterial(): SpriteNodeMaterial {
        const material = new SpriteNodeMaterial({
            map: this._haloTexture,
            color: LighthouseThreeActor._STORM_LIGHT_COLOR,
            blending: AdditiveBlending,
            depthWrite: false,
            sizeAttenuation: false,
            fog: false,
        });
        const toCamera = cameraPosition.sub(modelPosition);
        const offset = toCamera.length().mul(this._haloMaxCameraShare).min(this._haloOffset);
        material.positionNode = toCamera.normalize().mul(offset);
        material.scaleNode = this._haloSize;
        return material;
    }

    private _generateHalo(): Sprite {
        const halo = new Sprite(this._haloMaterial);
        halo.position.copy(this._beamPivot.position);
        this.add(halo);
        return halo;
    }

    private _generateBeamGeometry(): ConeGeometry {
        return BeamThreeMaterial.CreateGeometry(LighthouseThreeActor._BEAM_RADIAL_SEGMENTS);
    }

    private _generateBeamMaterial(): BeamThreeMaterial {
        const mistNoise = this._noisyFog.getDriftingNoiseNode(positionWorld.mul(this._beamMistScale));
        return new BeamThreeMaterial(LighthouseThreeActor._BEAM_MATERIAL_PARAMETERS, mistNoise);
    }

    private _fitToLightHeight(): void {
        this._gltfObject.scale.setScalar(LighthouseModel.lightHeight / this._projector.position.y);
    }

    private _generateBeamPivot(): Group {
        const pivot = new Group();
        pivot.position.copy(this._projector.position).multiply(this._gltfObject.scale);
        pivot.add(this._projector);
        this._projector.position.setScalar(0);
        this._projector.scale.copy(this._gltfObject.scale);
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

    private _applyVisibility(): void {
        const { beamVisibility, beamCoreVisibility, haloVisibility } = this._fogZoneParams;
        const { intensity, coreStrength } = this._beamParams;
        const fogWeight = ZoneModel.getBoatWeight(ZoneId.FOG);
        const beamIntensity = this._power * intensity * MathUtils.lerp(1, beamVisibility, fogWeight);
        const haloOpacity = this._power * MathUtils.lerp(1, haloVisibility, fogWeight);
        this._beamMaterial.intensity.value = beamIntensity;
        this._beamMaterial.coreStrength.value = coreStrength * MathUtils.lerp(1, beamCoreVisibility, fogWeight);
        this._haloMaterial.opacity = haloOpacity;
        this._setBeamsVisible(beamIntensity > 0);
        this._halo.visible = haloOpacity > 0;
    }

    private _setBeamsVisible(isVisible: boolean): void {
        for (const beam of this._beams) beam.visible = isVisible;
    }

    public override update(dt: number): void {
        super.update(dt);
        const hasLightChanged =
            GameModel.lighthouseLitWeight !== this._litWeight || GameModel.lighthousePower !== this._power;
        if (hasLightChanged) this._applyLightColor();
        this._applyVisibility();
    }

    public override dispose(): void {
        this._towerMaterial.dispose();
        this._rockMaterial.dispose();
        this._projectorMaterial.dispose();
        this._haloTexture.dispose();
        this._haloMaterial.dispose();
        this._beamGeometry.dispose();
        this._beamMaterial.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const lighthouseFolder = folder.addFolder({ title: 'Lighthouse', expanded: false });
        super.setupDebug(lighthouseFolder);
        this._setupWhiteLightDebug(DebugManager.getSectionFolder(DebugSectionId.MENU, 'Lighthouse'));
        const seaFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Lighthouse');
        this._towerMaterial.setupDebug(seaFolder, 'Tower');
        this._rockMaterial.setupDebug(seaFolder, 'Rock');
        this._setupRedLightDebug(seaFolder);
        this._setupBeamsDebug(seaFolder);
        this._setupFogZoneDebug(DebugManager.getSectionFolder(DebugSectionId.FOG, 'Lighthouse'));
    }

    private _setupWhiteLightDebug(folder: FolderApi): void {
        const whiteLightFolder = folder.addFolder({ title: 'White light (menu)', expanded: false });
        whiteLightFolder
            .addBinding({ color: this._litLightColor }, 'color', { label: 'litLightColor', color: { type: 'float' } })
            .on('change', () => this._applyLightColor());
    }

    private _setupRedLightDebug(folder: FolderApi): void {
        const redLightFolder = folder.addFolder({ title: 'Red light', expanded: false });
        redLightFolder
            .addBinding({ color: this._stormLightColor }, 'color', {
                label: 'stormLightColor',
                color: { type: 'float' },
            })
            .on('change', () => this._applyLightColor());
        redLightFolder.addBinding(this._haloSize, 'value', { label: 'haloSize', min: 0.01, max: 0.3, step: 0.005 });
        this._light.setupDebug(redLightFolder);
        const detailsFolder = redLightFolder.addFolder({ title: 'Halo details', expanded: false });
        detailsFolder.addBinding(this._haloOffset, 'value', { label: 'haloOffset', min: 0, max: 100, step: 1 });
        detailsFolder.addBinding(this._haloMaxCameraShare, 'value', {
            label: 'haloMaxCameraShare',
            min: 0,
            max: 1,
            step: 0.01,
        });
    }

    private _setupBeamsDebug(folder: FolderApi): void {
        const beamFolder = folder.addFolder({ title: 'Beams', expanded: false });
        beamFolder.addBinding(this._beamParams, 'intensity', { min: 0, max: 2, step: 0.01 });
        beamFolder.addBinding(this._beamParams, 'coreStrength', { min: 0, max: 10, step: 0.1 });
        beamFolder.addBinding(this._beamMaterial.mist, 'value', { label: 'mist', min: 0, max: 1, step: 0.01 });
        beamFolder.addBinding(this._beamParams, 'length', { min: 100, max: 3000, step: 10 });
        beamFolder.addBinding(this._beamParams, 'halfAngle', { min: 0.2, max: 10, step: 0.1 });
        beamFolder.addBinding(this._beamParams, 'tilt', { min: -10, max: 10, step: 0.1 });
        this._beamSpinBehavior.setupTurnDebug(beamFolder);
        const detailsFolder = beamFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._beamMaterial.lengthFalloff, 'value', {
            label: 'lengthFalloff',
            min: 0.05,
            max: 4,
            step: 0.05,
        });
        detailsFolder.addBinding(this._beamMaterial.edgeFalloff, 'value', {
            label: 'edgeFalloff',
            min: 0.1,
            max: 8,
            step: 0.1,
        });
        detailsFolder.addBinding(this._beamMaterial.coreFalloff, 'value', {
            label: 'coreFalloff',
            min: 1,
            max: 40,
            step: 0.5,
        });
        detailsFolder.addBinding(this._beamMistScale, 'value', {
            label: 'mistScale',
            min: 0.001,
            max: 0.2,
            step: 0.001,
        });
        this._beamMaterial.setupDebug(detailsFolder);
        beamFolder.on('change', () => this._applyBeamParams(this._beams));
    }

    private _setupFogZoneDebug(folder: FolderApi): void {
        folder.addBinding(this._fogZoneParams, 'beamVisibility', {
            label: 'fogZoneBeamVisibility',
            min: 0,
            max: 1,
            step: 0.01,
        });
        folder.addBinding(this._fogZoneParams, 'beamCoreVisibility', {
            label: 'fogZoneBeamCoreVisibility',
            min: 0,
            max: 1,
            step: 0.01,
        });
        folder.addBinding(this._fogZoneParams, 'haloVisibility', {
            label: 'fogZoneHaloVisibility',
            min: 0,
            max: 1,
            step: 0.01,
        });
    }
}

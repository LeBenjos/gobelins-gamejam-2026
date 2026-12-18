import BoatBreakThreeBehavior from '@/behaviors/threes/BoatBreakThreeBehavior';
import BoatFloatThreeBehavior from '@/behaviors/threes/BoatFloatThreeBehavior';
import BoatMotionThreeBehavior from '@/behaviors/threes/BoatMotionThreeBehavior';
import BoatSinkThreeBehavior from '@/behaviors/threes/BoatSinkThreeBehavior';
import HullDamageThreeBehavior from '@/behaviors/threes/HullDamageThreeBehavior';
import HullDebrisThreeBehavior from '@/behaviors/threes/HullDebrisThreeBehavior';
import LampAimThreeBehavior from '@/behaviors/threes/LampAimThreeBehavior';
import LampPowerThreeBehavior from '@/behaviors/threes/LampPowerThreeBehavior';
import { AssetId } from '@/constants/AssetId';
import { Object3DId } from '@/constants/Object3DId';
import { ThreeLayerId } from '@/constants/ThreeLayerId';
import BeamThreeMaterial, { type BeamThreeMaterialParameters } from '@/materials/threes/beams/BeamThreeMaterial';
import DustThreeMaterial, { type DustThreeMaterialParameters } from '@/materials/threes/dusts/DustThreeMaterial';
import ToonThreeMaterial, { type ToonThreeMaterialParameters } from '@/materials/threes/toons/ToonThreeMaterial';
import BoatModel from '@/models/BoatModel';
import LampModel from '@/models/LampModel';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import type SheenThreeShader from '@/shaders/threes/SheenThreeShader';
import type Waves from '@/tools/Waves';
import GeometryUtils, { type GeometryHalves } from '@/utils/GeometryUtils';
import ThreeGltfActorBase from '@/views/threes/bases/actors/ThreeGltfActorBase';
import {
    Box3,
    type BufferGeometry,
    type ConeGeometry,
    EqualStencilFunc,
    Group,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    Object3D,
    ReplaceStencilOp,
    SpotLight,
    Sprite,
    Vector3,
    type MaterialParameters,
    type MeshBasicMaterialParameters,
    type MeshStandardMaterialParameters,
} from 'three';
import { diffuseColor, Fn, If, normalWorld, output, positionWorld, shadow, vec3, vec4 } from 'three/tsl';
import { type Node, type ShadowNode } from 'three/webgpu';
import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import type { FolderApi } from 'tweakpane';

export default class BoatThreeActor extends ThreeGltfActorBase {
    private static readonly _DEFAULT_MATERIAL_PARAMETERS: ToonThreeMaterialParameters = {
        color: 0x2a2a2a,
        shadowShade: 0.08,
        midShade: 0.4,
        midThreshold: 0,
        litThreshold: 0.5,
        lightBands: 2,
    };
    private static readonly _DEFAULT_LAMP_MATERIAL_PARAMETERS: ToonThreeMaterialParameters = {
        ...BoatThreeActor._DEFAULT_MATERIAL_PARAMETERS,
        color: 0x1a1a1a,
    };
    private static readonly _HULL_STENCIL_REF: number = 1;
    private static readonly _HULL_STENCIL_OPTIONS: MaterialParameters = {
        stencilWrite: true,
        stencilRef: BoatThreeActor._HULL_STENCIL_REF,
        stencilZPass: ReplaceStencilOp,
    };
    private static readonly _WATER_MASK_MATERIAL_OPTIONS: MeshBasicMaterialParameters = {
        colorWrite: false,
        stencilWrite: true,
        stencilRef: BoatThreeActor._HULL_STENCIL_REF,
        stencilFunc: EqualStencilFunc,
    };
    private static readonly _HULL_RENDER_ORDER: number = -2;
    private static readonly _WATER_MASK_RENDER_ORDER: number = -1;
    private static readonly _DEFAULT_LAMP_GLASS_MATERIAL_OPTIONS: MeshStandardMaterialParameters = {
        color: 0x222222,
        emissive: 0xf4f4f4,
        roughness: 0.5,
    };
    private static readonly _LAMP_LIGHT_COLOR: number = 0xf4f4f4;
    private static readonly _LAMP_LIGHT_PENUMBRA: number = 0;
    private static readonly _LAMP_LIGHT_DECAY: number = 1;
    private static readonly _LAMP_LIGHT_MAX_INTENSITY: number = 500;
    private static readonly _LAMP_SHADOW_MAP_SIZE: number = 512;
    private static readonly _LAMP_SHADOW_NEAR: number = 0.5;
    private static readonly _LAMP_SHADOW_BIAS: number = -0.0005;
    private static readonly _LAMP_SHADOW_NORMAL_BIAS: number = 0.05;
    private static readonly _LAMP_BEAM_RADIAL_SEGMENTS: number = 32;
    private static readonly _LAMP_BEAM_MATERIAL_PARAMETERS: BeamThreeMaterialParameters = {
        color: BoatThreeActor._LAMP_LIGHT_COLOR,
        intensity: 0.875,
        lengthFalloff: 1.6,
        edgeFalloff: 2,
        coreFalloff: 1,
        coreStrength: 0,
        mist: 0,
        softDistance: 8,
        fog: true,
    };
    private static readonly _DUST_COUNT: number = 48;
    private static readonly _DEFAULT_DUST_MATERIAL_PARAMETERS: DustThreeMaterialParameters = {
        color: 0x6a6a6a,
        opacity: 0.4,
        lifetime: 1.8,
        drag: 2.5,
        growth: 2,
        rise: 0.3,
        spin: 0.5,
        softDistance: 0.5,
    };

    private readonly _waves: Waves;
    private readonly _lampBeamShader: LampBeamThreeShader;
    private readonly _lantern: LanternThreeShader;
    private readonly _sheen: SheenThreeShader;
    private readonly _sinkGroup: Group;
    private readonly _floatGroup: Group;
    private readonly _wholeGroup: Group;
    private readonly _bowPivot: Group;
    private readonly _sternPivot: Group;
    private readonly _material: ToonThreeMaterial;
    private readonly _hull: Mesh;
    private readonly _waterMaskMaterial: MeshBasicMaterial;
    private readonly _waterMask: Mesh;
    private readonly _halfGeometries: GeometryHalves;
    private readonly _bowHalf: Mesh;
    private readonly _sternHalf: Mesh;
    private readonly _lampHead: Group;
    private readonly _lampMaterial: ToonThreeMaterial;
    private readonly _lamp: Mesh;
    private readonly _lampGlassMaterial: MeshStandardMaterial;
    private readonly _lampGlass: Mesh;
    private readonly _lampLight: SpotLight;
    private readonly _lampShadow: ShadowNode;
    private readonly _lampBeamGeometry: ConeGeometry;
    private readonly _lampBeamMaterial: BeamThreeMaterial;
    private readonly _lampBeam: Mesh;
    private readonly _dustMaterial: DustThreeMaterial;
    private readonly _dust: Sprite;
    private readonly _motionBehavior: BoatMotionThreeBehavior;
    private readonly _floatBehavior: BoatFloatThreeBehavior;
    private readonly _sinkBehavior: BoatSinkThreeBehavior;
    private readonly _breakBehavior: BoatBreakThreeBehavior;
    private readonly _hullDamageBehavior: HullDamageThreeBehavior;
    private readonly _hullDebrisBehavior: HullDebrisThreeBehavior;
    private readonly _lampAimBehavior: LampAimThreeBehavior;
    private readonly _lampPowerBehavior: LampPowerThreeBehavior;

    constructor(
        waves: Waves,
        lampBeamShader: LampBeamThreeShader,
        lantern: LanternThreeShader,
        sheen: SheenThreeShader
    ) {
        super(AssetId.THREE_GLTF_BOAT);
        this._waves = waves;
        this._lampBeamShader = lampBeamShader;
        this._lantern = lantern;
        this._sheen = sheen;
        this._sinkGroup = this._generateSinkGroup();
        this._floatGroup = this._generateFloatGroup();
        this._wholeGroup = this._generateWholeGroup();
        this._bowPivot = this._generateBreakPivot();
        this._sternPivot = this._generateBreakPivot();
        this._material = this._generateHullMaterial();
        this._hull = this._generateHull();
        this._waterMaskMaterial = this._generateWaterMaskMaterial();
        this._waterMask = this._generateWaterMask();
        this._halfGeometries = this._generateHalfGeometries();
        this._bowHalf = this._generateHalf(this._bowPivot, this._halfGeometries.front);
        this._sternHalf = this._generateHalf(this._sternPivot, this._halfGeometries.back);
        this._lampHead = this._generateLampHead();
        this._lampMaterial = this._generateMaterial(BoatThreeActor._DEFAULT_LAMP_MATERIAL_PARAMETERS);
        this._lamp = this._generateLamp();
        this._lampGlassMaterial = this._generateLampGlassMaterial();
        this._lampGlass = this._generateLampGlass();
        this._lampLight = this._generateLampLight();
        this._lampShadow = this._generateLampShadow();
        this._lampBeamGeometry = this._generateLampBeamGeometry();
        this._lampBeamMaterial = this._generateLampBeamMaterial();
        this._lampBeam = this._generateLampBeam();
        this._dustMaterial = this._generateDustMaterial();
        this._dust = this._generateDust();
        this._motionBehavior = this._generateMotionBehavior();
        this._floatBehavior = this._generateFloatBehavior();
        this._sinkBehavior = this._generateSinkBehavior();
        this._breakBehavior = this._generateBreakBehavior();
        this._hullDamageBehavior = this._generateHullDamageBehavior();
        this._hullDebrisBehavior = this._generateHullDebrisBehavior();
        this._lampAimBehavior = this._generateLampAimBehavior();
        this._lampPowerBehavior = this._generateLampPowerBehavior();
    }

    private _generateSinkGroup(): Group {
        const sinkGroup = new Group();
        this.add(sinkGroup);
        return sinkGroup;
    }

    private _generateFloatGroup(): Group {
        const floatGroup = new Group();
        this._sinkGroup.add(floatGroup);
        return floatGroup;
    }

    private _generateWholeGroup(): Group {
        const wholeGroup = new Group();
        this._floatGroup.add(wholeGroup);
        return wholeGroup;
    }

    private _generateBreakPivot(): Group {
        const pivot = new Group();
        pivot.position.z = BoatModel.breakOffset;
        this._floatGroup.add(pivot);
        return pivot;
    }

    private _generateMaterial(parameters: ToonThreeMaterialParameters): ToonThreeMaterial {
        const material = new ToonThreeMaterial(parameters);
        const lanternLight = this._lantern.getLightNode(positionWorld, normalWorld);
        material.emissiveNode = diffuseColor.rgb.mul(material.getBandedLightNode(lanternLight));
        material.outputNode = vec4(output.rgb.add(this._sheen.getSheenNode(positionWorld)), output.a);
        return material;
    }

    private _generateHullMaterial(): ToonThreeMaterial {
        const material = this._generateMaterial(BoatThreeActor._DEFAULT_MATERIAL_PARAMETERS);
        material.setValues(BoatThreeActor._HULL_STENCIL_OPTIONS);
        return material;
    }

    private _generateHull(): Mesh {
        const hull = this._getObjectByName<Mesh>(Object3DId.BOAT, Mesh);
        hull.material = this._material;
        hull.receiveShadow = true;
        hull.renderOrder = BoatThreeActor._HULL_RENDER_ORDER;
        this._wholeGroup.add(hull);
        return hull;
    }

    private _generateWaterMaskMaterial(): MeshBasicMaterial {
        return new MeshBasicMaterial(BoatThreeActor._WATER_MASK_MATERIAL_OPTIONS);
    }

    private _generateWaterMask(): Mesh {
        const waterMask = this._getObjectByName<Mesh>(Object3DId.BOAT_WATER_MASK, Mesh);
        waterMask.material = this._waterMaskMaterial;
        waterMask.renderOrder = BoatThreeActor._WATER_MASK_RENDER_ORDER;
        this._wholeGroup.add(waterMask);
        return waterMask;
    }

    private _generateHalfGeometries(): GeometryHalves {
        const broken = this._getObjectByName<Mesh>(Object3DId.BOAT_BROKEN, Mesh);
        return GeometryUtils.SplitAtZ(broken.geometry, BoatModel.breakOffset);
    }

    private _generateHalf(pivot: Group, geometry: BufferGeometry): Mesh {
        const half = new Mesh(geometry, this._material);
        half.position.z = -BoatModel.breakOffset;
        half.receiveShadow = true;
        half.renderOrder = BoatThreeActor._HULL_RENDER_ORDER;
        half.visible = false;
        pivot.add(half);
        return half;
    }

    private _generateLampHead(): Group {
        const lampHead = new Group();
        lampHead.position.set(0, LampModel.pivotHeight, LampModel.pivotForward - BoatModel.breakOffset);
        this._bowPivot.add(lampHead);
        return lampHead;
    }

    private _generateLamp(): Mesh {
        const lamp = this._getObjectByName<Mesh>(Object3DId.BOAT_LAMP, Mesh);
        lamp.material = this._lampMaterial;
        lamp.position.setScalar(0);
        this._lampHead.add(lamp);
        return lamp;
    }

    private _generateLampGlassMaterial(): MeshStandardMaterial {
        return new MeshStandardMaterial(BoatThreeActor._DEFAULT_LAMP_GLASS_MATERIAL_OPTIONS);
    }

    private _generateLampGlass(): Mesh {
        const lampGlass = this._getObjectByName<Mesh>(Object3DId.BOAT_LAMP_GLASS, Mesh);
        lampGlass.material = this._lampGlassMaterial;
        lampGlass.position.setScalar(0);
        this._lampHead.add(lampGlass);
        return lampGlass;
    }

    private _generateLampLight(): SpotLight {
        const light = new SpotLight(
            BoatThreeActor._LAMP_LIGHT_COLOR,
            0,
            LampModel.reach,
            LampModel.coneAngle,
            BoatThreeActor._LAMP_LIGHT_PENUMBRA,
            BoatThreeActor._LAMP_LIGHT_DECAY
        );
        light.position.setScalar(0);
        light.castShadow = true;
        light.shadow.mapSize.setScalar(BoatThreeActor._LAMP_SHADOW_MAP_SIZE);
        light.shadow.camera.near = BoatThreeActor._LAMP_SHADOW_NEAR;
        light.shadow.bias = BoatThreeActor._LAMP_SHADOW_BIAS;
        light.shadow.normalBias = BoatThreeActor._LAMP_SHADOW_NORMAL_BIAS;
        this._lampHead.add(light, light.target);
        return light;
    }

    private _generateLampShadow(): ShadowNode {
        const lampShadow = shadow(this._lampLight, this._lampLight.shadow);
        const occlusion = lampShadow as unknown as Node<'vec3'>;
        this._lampLight.shadow.shadowNode = Fn(() => {
            const light = vec3(0).toVar();
            If(this._lampBeamShader.power.greaterThan(0), () => {
                light.assign(occlusion.mul(this._lampBeamShader.getLightMaskNode(positionWorld)));
            });
            return light;
        })();
        return lampShadow;
    }

    private _generateLampBeamGeometry(): ConeGeometry {
        return BeamThreeMaterial.CreateGeometry(BoatThreeActor._LAMP_BEAM_RADIAL_SEGMENTS);
    }

    private _generateLampBeamMaterial(): BeamThreeMaterial {
        return new BeamThreeMaterial(BoatThreeActor._LAMP_BEAM_MATERIAL_PARAMETERS);
    }

    private _generateLampBeam(): Mesh {
        const lampBeam = new Mesh(this._lampBeamGeometry, this._lampBeamMaterial);
        lampBeam.frustumCulled = false;
        lampBeam.layers.set(ThreeLayerId.SOFT);
        this._lampHead.add(lampBeam);
        return lampBeam;
    }

    private _generateDustMaterial(): DustThreeMaterial {
        return new DustThreeMaterial(BoatThreeActor._DUST_COUNT, BoatThreeActor._DEFAULT_DUST_MATERIAL_PARAMETERS);
    }

    private _generateDust(): Sprite {
        const dust = new Sprite(this._dustMaterial);
        dust.count = 0;
        dust.frustumCulled = false;
        dust.layers.set(ThreeLayerId.SOFT);
        this.add(dust);
        return dust;
    }

    private _generateMotionBehavior(): BoatMotionThreeBehavior {
        return this._addBehavior(new BoatMotionThreeBehavior(this));
    }

    private _generateFloatBehavior(): BoatFloatThreeBehavior {
        const size = new Box3().setFromObject(this._hull).getSize(new Vector3());
        return this._addBehavior(new BoatFloatThreeBehavior(this._floatGroup, this._waves, size.z, size.x));
    }

    private _generateSinkBehavior(): BoatSinkThreeBehavior {
        return this._addBehavior(new BoatSinkThreeBehavior(this._sinkGroup));
    }

    private _generateBreakBehavior(): BoatBreakThreeBehavior {
        return this._addBehavior(
            new BoatBreakThreeBehavior(
                this._wholeGroup,
                { pivot: this._bowPivot, mesh: this._bowHalf },
                { pivot: this._sternPivot, mesh: this._sternHalf }
            )
        );
    }

    private _generateHullDamageBehavior(): HullDamageThreeBehavior {
        const damaged = this._getObjectByName<Mesh>(Object3DId.BOAT_DAMAGED, Mesh);
        const broken = this._getObjectByName<Mesh>(Object3DId.BOAT_BROKEN, Mesh);
        damaged.removeFromParent();
        broken.removeFromParent();
        return this._addBehavior(
            new HullDamageThreeBehavior(this._hull, [this._hull.geometry, damaged.geometry, broken.geometry])
        );
    }

    private _generateHullDebrisBehavior(): HullDebrisThreeBehavior {
        const levels = [Object3DId.BOAT_DAMAGED_DEBRIS, Object3DId.BOAT_BROKEN_DEBRIS].map((id) =>
            this._generateDebris(id)
        );
        return this._addBehavior(new HullDebrisThreeBehavior(this._floatGroup, levels, this._dust, this._dustMaterial));
    }

    private _generateDebris(id: Object3DId): Mesh[] {
        const group = this._getObjectByName<Object3D>(id, Object3D);
        const pieces = group.children.filter((child): child is Mesh => child instanceof Mesh);
        if (pieces.length === 0) throw new Error(`[BoatThreeActor]: no debris in '${id}'`);
        for (const piece of pieces) {
            piece.material = this._material;
            piece.receiveShadow = true;
            this._floatGroup.add(piece);
        }
        group.removeFromParent();
        return pieces;
    }

    private _generateLampAimBehavior(): LampAimThreeBehavior {
        return this._addBehavior(new LampAimThreeBehavior(this._lampHead, this._lampLight, this._lampBeam));
    }

    private _generateLampPowerBehavior(): LampPowerThreeBehavior {
        return this._addBehavior(
            new LampPowerThreeBehavior(
                this._lampLight,
                this._lampGlassMaterial,
                BoatThreeActor._LAMP_LIGHT_MAX_INTENSITY,
                this._lampBeamMaterial
            )
        );
    }

    private _setupLampLightDebug(folder: FolderApi): void {
        const lightFolder = folder.addFolder({ title: 'Light', expanded: false });
        lightFolder.addBinding(this._lampLight, 'color', { color: { type: 'float' } });
        lightFolder.addBinding(this._lampLight, 'penumbra', { min: 0, max: 1, step: 0.01 });
        const detailsFolder = lightFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._lampLight, 'decay', { min: 0, max: 4, step: 0.05 });
    }

    private _setupLampShadowDebug(folder: FolderApi): void {
        const shadowFolder = folder.addFolder({ title: 'Lamp light', expanded: false });
        shadowFolder.addBinding(this._lampLight.shadow, 'bias', {
            label: 'shadowBias',
            min: -0.01,
            max: 0.01,
            step: 0.0001,
        });
        shadowFolder.addBinding(this._lampLight.shadow, 'normalBias', {
            label: 'shadowNormalBias',
            min: 0,
            max: 0.5,
            step: 0.005,
        });
    }

    private _setupLampGlassDebug(folder: FolderApi): void {
        const glassFolder = folder.addFolder({ title: 'Glass', expanded: false });
        glassFolder.addBinding(this._lampGlassMaterial, 'color', { color: { type: 'float' } });
        glassFolder.addBinding(this._lampGlassMaterial, 'emissive', { color: { type: 'float' } });
        const detailsFolder = glassFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._lampGlassMaterial, 'roughness', { min: 0, max: 1, step: 0.01 });
    }

    private _setupLampBeamDebug(folder: FolderApi): void {
        const beamFolder = folder.addFolder({ title: 'Beam on the water', expanded: false });
        beamFolder.addBinding(this._lampBeamMaterial, 'beamColor', { label: 'color', color: { type: 'float' } });
        beamFolder.addBinding(this._lampBeamMaterial.coreStrength, 'value', {
            label: 'coreStrength',
            min: 0,
            max: 4,
            step: 0.01,
        });
        const detailsFolder = beamFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._lampBeamMaterial.lengthFalloff, 'value', {
            label: 'lengthFalloff',
            min: 0,
            max: 6,
            step: 0.05,
        });
        detailsFolder.addBinding(this._lampBeamMaterial.edgeFalloff, 'value', {
            label: 'edgeFalloff',
            min: 0,
            max: 6,
            step: 0.05,
        });
        detailsFolder.addBinding(this._lampBeamMaterial.coreFalloff, 'value', {
            label: 'coreFalloff',
            min: 0,
            max: 6,
            step: 0.05,
        });
        detailsFolder.addBinding(this._lampBeamMaterial.softDistance, 'value', {
            label: 'beamSoftDistance',
            min: 0.1,
            max: 20,
            step: 0.1,
        });
    }

    public override dispose(): void {
        this._material.dispose();
        this._waterMaskMaterial.dispose();
        this._halfGeometries.front.dispose();
        this._halfGeometries.back.dispose();
        this._lampMaterial.dispose();
        this._lampGlassMaterial.dispose();
        this._lampLight.dispose();
        this._lampShadow.dispose();
        this._lampBeamGeometry.dispose();
        this._lampBeamMaterial.dispose();
        this._dustMaterial.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const boatFolder = folder.addFolder({ title: 'Boat', expanded: false });
        super.setupDebug(boatFolder);
        this._setupLampShadowDebug(boatFolder);
        const boatSectionFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Boat');
        this._material.setupDebug(boatSectionFolder, 'Hull material');
        this._lampMaterial.setupDebug(boatSectionFolder, 'Lamp housing material');
        const lampSectionFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Lamp');
        this._setupLampLightDebug(lampSectionFolder);
        this._setupLampGlassDebug(lampSectionFolder);
        this._setupLampBeamDebug(lampSectionFolder);
        this._dustMaterial.setupDebug(
            DebugManager.getSectionFolder(DebugSectionId.SHIPWRECK, 'Debris and dust'),
            'Dust material'
        );
    }

    public get lampShadow(): Node<'vec3'> {
        return this._lampShadow as unknown as Node<'vec3'>;
    }
}

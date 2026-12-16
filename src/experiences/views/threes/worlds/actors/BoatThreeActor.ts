import BoatFloatThreeBehavior from '@/behaviors/threes/BoatFloatThreeBehavior';
import BoatMotionThreeBehavior from '@/behaviors/threes/BoatMotionThreeBehavior';
import HullBlinkThreeBehavior from '@/behaviors/threes/HullBlinkThreeBehavior';
import LampAimThreeBehavior from '@/behaviors/threes/LampAimThreeBehavior';
import LampPowerThreeBehavior from '@/behaviors/threes/LampPowerThreeBehavior';
import { ThreeLayerId } from '@/constants/ThreeLayerId';
import BeamThreeMaterial, { type BeamThreeMaterialParameters } from '@/materials/threes/beams/BeamThreeMaterial';
import LampModel from '@/models/LampModel';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import type Waves from '@/tools/Waves';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import {
    BoxGeometry,
    type ConeGeometry,
    CylinderGeometry,
    Group,
    Mesh,
    MeshStandardMaterial,
    SpotLight,
    Vector3,
    type MeshStandardMaterialParameters,
} from 'three';
import { diffuseColor, normalWorld, positionWorld, shadow } from 'three/tsl';
import { MeshStandardNodeMaterial, type Node, type ShadowNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export default class BoatThreeActor extends ThreeActorBase {
    private static readonly _SIZE: Vector3 = new Vector3(1.2, 0.6, 3);
    private static readonly _DRAFT: number = 0.25;
    private static readonly _DEFAULT_MATERIAL_OPTIONS: MeshStandardMaterialParameters = {
        color: 0xd8d8d8,
        roughness: 0.6,
    };
    private static readonly _LAMP_RADIUS: number = 0.15;
    private static readonly _LAMP_LENGTH: number = 0.35;
    private static readonly _LAMP_RADIAL_SEGMENTS: number = 12;
    private static readonly _DEFAULT_LAMP_MATERIAL_OPTIONS: MeshStandardMaterialParameters = {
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

    private readonly _waves: Waves;
    private readonly _lampBeamShader: LampBeamThreeShader;
    private readonly _lantern: LanternThreeShader;
    private readonly _floatGroup: Group;
    private readonly _geometry: BoxGeometry;
    private readonly _material: MeshStandardNodeMaterial;
    private readonly _mesh: Mesh;
    private readonly _lampHead: Group;
    private readonly _lampGeometry: CylinderGeometry;
    private readonly _lampMaterial: MeshStandardMaterial;
    private readonly _lampMesh: Mesh;
    private readonly _lampLight: SpotLight;
    private readonly _lampShadow: ShadowNode;
    private readonly _lampBeamGeometry: ConeGeometry;
    private readonly _lampBeamMaterial: BeamThreeMaterial;
    private readonly _lampBeam: Mesh;
    private readonly _motionBehavior: BoatMotionThreeBehavior;
    private readonly _floatBehavior: BoatFloatThreeBehavior;
    private readonly _hullBlinkBehavior: HullBlinkThreeBehavior;
    private readonly _lampAimBehavior: LampAimThreeBehavior;
    private readonly _lampPowerBehavior: LampPowerThreeBehavior;

    constructor(waves: Waves, lampBeamShader: LampBeamThreeShader, lantern: LanternThreeShader) {
        super();
        this._waves = waves;
        this._lampBeamShader = lampBeamShader;
        this._lantern = lantern;
        this._floatGroup = this._generateFloatGroup();
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
        this._lampHead = this._generateLampHead();
        this._lampGeometry = this._generateLampGeometry();
        this._lampMaterial = this._generateLampMaterial();
        this._lampMesh = this._generateLampMesh();
        this._lampLight = this._generateLampLight();
        this._lampShadow = this._generateLampShadow();
        this._lampBeamGeometry = this._generateLampBeamGeometry();
        this._lampBeamMaterial = this._generateLampBeamMaterial();
        this._lampBeam = this._generateLampBeam();
        this._motionBehavior = this._generateMotionBehavior();
        this._floatBehavior = this._generateFloatBehavior();
        this._hullBlinkBehavior = this._generateHullBlinkBehavior();
        this._lampAimBehavior = this._generateLampAimBehavior();
        this._lampPowerBehavior = this._generateLampPowerBehavior();
    }

    private _generateFloatGroup(): Group {
        const floatGroup = new Group();
        this.add(floatGroup);
        return floatGroup;
    }

    private _generateGeometry(): BoxGeometry {
        const { x, y, z } = BoatThreeActor._SIZE;
        return new BoxGeometry(x, y, z);
    }

    private _generateMaterial(): MeshStandardNodeMaterial {
        const material = new MeshStandardNodeMaterial(BoatThreeActor._DEFAULT_MATERIAL_OPTIONS);
        material.emissiveNode = diffuseColor.rgb.mul(this._lantern.getLightNode(positionWorld, normalWorld));
        return material;
    }

    private _generateMesh(): Mesh {
        const mesh = new Mesh(this._geometry, this._material);
        mesh.position.y = BoatThreeActor._SIZE.y / 2 - BoatThreeActor._DRAFT;
        mesh.receiveShadow = true;
        this._floatGroup.add(mesh);
        return mesh;
    }

    private _generateLampHead(): Group {
        const lampHead = new Group();
        lampHead.position.set(0, LampModel.pivotHeight, LampModel.pivotForward);
        this._floatGroup.add(lampHead);
        return lampHead;
    }

    private _generateLampGeometry(): CylinderGeometry {
        const geometry = new CylinderGeometry(
            BoatThreeActor._LAMP_RADIUS,
            BoatThreeActor._LAMP_RADIUS,
            BoatThreeActor._LAMP_LENGTH,
            BoatThreeActor._LAMP_RADIAL_SEGMENTS
        );
        geometry.rotateX(Math.PI / 2);
        return geometry;
    }

    private _generateLampMaterial(): MeshStandardMaterial {
        return new MeshStandardMaterial(BoatThreeActor._DEFAULT_LAMP_MATERIAL_OPTIONS);
    }

    private _generateLampMesh(): Mesh {
        const lampMesh = new Mesh(this._lampGeometry, this._lampMaterial);
        this._lampHead.add(lampMesh);
        return lampMesh;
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
        this._lampLight.shadow.shadowNode = occlusion.mul(this._lampBeamShader.getLightMaskNode(positionWorld));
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

    private _generateMotionBehavior(): BoatMotionThreeBehavior {
        return this._addBehavior(new BoatMotionThreeBehavior(this));
    }

    private _generateFloatBehavior(): BoatFloatThreeBehavior {
        return this._addBehavior(
            new BoatFloatThreeBehavior(this._floatGroup, this._waves, BoatThreeActor._SIZE.z, BoatThreeActor._SIZE.x)
        );
    }

    private _generateHullBlinkBehavior(): HullBlinkThreeBehavior {
        return this._addBehavior(new HullBlinkThreeBehavior(this._mesh));
    }

    private _generateLampAimBehavior(): LampAimThreeBehavior {
        return this._addBehavior(new LampAimThreeBehavior(this._lampHead, this._lampLight, this._lampBeam));
    }

    private _generateLampPowerBehavior(): LampPowerThreeBehavior {
        return this._addBehavior(
            new LampPowerThreeBehavior(
                this._lampLight,
                this._lampMaterial,
                BoatThreeActor._LAMP_LIGHT_MAX_INTENSITY,
                this._lampBeamMaterial
            )
        );
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        this._lampGeometry.dispose();
        this._lampMaterial.dispose();
        this._lampLight.dispose();
        this._lampShadow.dispose();
        this._lampBeamGeometry.dispose();
        this._lampBeamMaterial.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const boatFolder = folder.addFolder({ title: 'Boat', expanded: false });
        super.setupDebug(boatFolder);
        boatFolder.addBinding(this._lampBeamMaterial.softDistance, 'value', {
            label: 'beamSoftDistance',
            min: 0.1,
            max: 20,
            step: 0.1,
        });
    }

    public get lampShadow(): Node<'vec3'> {
        return this._lampShadow as unknown as Node<'vec3'>;
    }
}

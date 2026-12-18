import { AssetId } from '@/constants/AssetId';
import ToonThreeMaterial, { type ToonThreeMaterialParameters } from '@/materials/threes/toons/ToonThreeMaterial';
import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import ThreeAssetManager from '@/managers/threes/ThreeAssetManager';
import RocksModel from '@/models/RocksModel';
import type HornThreeShader from '@/shaders/threes/HornThreeShader';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import type SheenThreeShader from '@/shaders/threes/SheenThreeShader';
import Rng from '@/tools/Rng';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { BatchedMesh, Box3, Color, Mesh, Object3D, type BufferGeometry, type Matrix4 } from 'three';
import {
    diffuseColor,
    float,
    interleavedGradientNoise,
    mix,
    normalView,
    normalWorld,
    output,
    positionViewDirection,
    positionWorld,
    screenCoordinate,
    smoothstep,
    step,
    uniform,
    vec4,
} from 'three/tsl';
import type { UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface RockFootprint {
    x: number;
    z: number;
    radius: number;
}

export default class RocksThreeActor extends ThreeActorBase {
    private static readonly _DEFAULT_MATERIAL_PARAMETERS: ToonThreeMaterialParameters = {
        color: 0x0a0a0a,
        shadowShade: 0.08,
        midShade: 0.4,
        midThreshold: 0,
        litThreshold: 0.5,
        lightBands: 2,
    };

    private static readonly _DEFAULT_BRIGHTNESS: number = 0.25;
    private static readonly _DEFAULT_WATERLINE_BLEND: number = 0.7;
    private static readonly _UNIT_RADIUS: number = 0.5;
    private static readonly _FOOTPRINT_X_KEY: string = 'footprintX';
    private static readonly _FOOTPRINT_Z_KEY: string = 'footprintZ';
    private static readonly _FOOTPRINT_RADIUS_KEY: string = 'footprintRadius';
    private static readonly _BASE_HEIGHT: number = 0.02;
    private static readonly _SKIRT_DEPTH: number = 3;
    private static readonly _DEFAULT_REVEAL_COLOR: number = 0xd8e4ff;
    private static readonly _DEFAULT_REVEAL_INTENSITY: number = 0.6;
    private static readonly _DEFAULT_REVEAL_RIM_START: number = 0.4;
    private static readonly _REVEALED_THRESHOLD: number = 0.001;
    private static readonly _MAX_ASPECT_GAP: number = Math.log(1.5);
    private static readonly _POSITION_HASH_SCALE: number = 100;

    private readonly _horn: HornThreeShader;
    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _lantern: LanternThreeShader;
    private readonly _lampBeam: LampBeamThreeShader;
    private readonly _sheen: SheenThreeShader;
    private readonly _variantAspects: Float64Array;
    private readonly _brightness: UniformNode<'float', number> = uniform(RocksThreeActor._DEFAULT_BRIGHTNESS);
    private readonly _waterlineBlend: UniformNode<'float', number> = uniform(RocksThreeActor._DEFAULT_WATERLINE_BLEND);
    private readonly _revealColor: UniformNode<'color', Color> = uniform(
        new Color(RocksThreeActor._DEFAULT_REVEAL_COLOR)
    );
    private readonly _revealIntensity: UniformNode<'float', number> = uniform(
        RocksThreeActor._DEFAULT_REVEAL_INTENSITY
    );
    private readonly _revealRimStart: UniformNode<'float', number> = uniform(RocksThreeActor._DEFAULT_REVEAL_RIM_START);
    private readonly _material: ToonThreeMaterial;
    private readonly _mesh: BatchedMesh;
    private readonly _instance = new Object3D();
    private readonly _variantRng = new Rng(0);
    private _isDirty = true;

    constructor(
        horn: HornThreeShader,
        noisyFog: NoisyFogThreeShader,
        lantern: LanternThreeShader,
        lampBeam: LampBeamThreeShader,
        sheen: SheenThreeShader
    ) {
        super();
        this._horn = horn;
        this._noisyFog = noisyFog;
        this._lantern = lantern;
        this._lampBeam = lampBeam;
        this._sheen = sheen;
        this._variantAspects = this._generateVariantAspects();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private static _GetVariantMeshes(): Mesh[] {
        const meshes: Mesh[] = [];
        ThreeAssetManager.getGltf(AssetId.THREE_GLTF_ROCKS).scene.traverse((child) => {
            if (RocksThreeActor._IsMesh(child)) meshes.push(child);
        });
        if (meshes.length === 0) throw new Error('[RocksThreeActor]: the rocks glTF holds no mesh');
        return meshes;
    }

    private static _IsMesh(object: Object3D): object is Mesh {
        return object instanceof Mesh;
    }

    private static _GetBox(geometry: BufferGeometry): Box3 {
        if (!geometry.boundingBox) throw new Error('[RocksThreeActor]: a rock of the glTF has no bounding box');
        return geometry.boundingBox;
    }

    private static _GetFootprint(mesh: Mesh): RockFootprint {
        return {
            x: RocksThreeActor._ReadExtra(mesh, RocksThreeActor._FOOTPRINT_X_KEY),
            z: RocksThreeActor._ReadExtra(mesh, RocksThreeActor._FOOTPRINT_Z_KEY),
            radius: RocksThreeActor._ReadExtra(mesh, RocksThreeActor._FOOTPRINT_RADIUS_KEY),
        };
    }

    private static _ReadExtra(mesh: Mesh, key: string): number {
        const value: unknown = mesh.userData[key];
        if (typeof value !== 'number')
            throw new Error(`[RocksThreeActor]: the rock '${mesh.name}' has no '${key}', export the rocks again`);
        return value;
    }

    private static _GetHeight(mesh: Mesh): number {
        const box = RocksThreeActor._GetBox(mesh.geometry);
        return box.max.y - box.min.y;
    }

    private static _ToUnitGeometry(mesh: Mesh): BufferGeometry {
        const footprint = RocksThreeActor._GetFootprint(mesh);
        const horizontalScale = RocksThreeActor._UNIT_RADIUS / footprint.radius;
        const unitGeometry = mesh.geometry.clone();
        unitGeometry.translate(-footprint.x, -RocksThreeActor._GetBox(mesh.geometry).min.y, -footprint.z);
        unitGeometry.scale(horizontalScale, 1 / RocksThreeActor._GetHeight(mesh), horizontalScale);
        const position = unitGeometry.getAttribute('position');
        for (let index = 0; index < position.count; index++) {
            if (position.getY(index) < RocksThreeActor._BASE_HEIGHT)
                position.setY(index, -RocksThreeActor._SKIRT_DEPTH);
        }
        return unitGeometry;
    }

    private static _GetAspectGap(variantAspect: number, aspect: number): number {
        return Math.abs(Math.log(variantAspect / aspect));
    }

    private _generateVariantAspects(): Float64Array {
        const meshes = RocksThreeActor._GetVariantMeshes();
        const aspects = new Float64Array(meshes.length);
        meshes.forEach((mesh, variant) => {
            aspects[variant] = RocksThreeActor._GetHeight(mesh) / (2 * RocksThreeActor._GetFootprint(mesh).radius);
        });
        return aspects;
    }

    private _generateMaterial(): ToonThreeMaterial {
        const material = new ToonThreeMaterial(RocksThreeActor._DEFAULT_MATERIAL_PARAMETERS);
        const grazing = normalView.dot(positionViewDirection).abs().oneMinus();
        const edge = smoothstep(this._revealRimStart, 1, grazing);
        const revealStrength = this._horn.getRevealNode(positionWorld).min(1);
        const reveal = this._revealColor.mul(revealStrength).mul(edge).mul(this._revealIntensity);
        const isRevealed = step(RocksThreeActor._REVEALED_THRESHOLD, revealStrength);
        material.opacityNode = float(1).sub(this._noisyFog.getLostInFogNode().mul(float(1).sub(isRevealed)));
        material.alphaTestNode = interleavedGradientNoise(screenCoordinate.xy);
        const lanternLight = this._lantern.getLightNode(positionWorld, normalWorld);
        material.emissiveNode = diffuseColor.rgb.mul(material.getBandedLightNode(lanternLight));
        const aboveWaterline = smoothstep(0, this._waterlineBlend, positionWorld.y);
        const fogLight = this._lampBeam.getLightNode(positionWorld).max(this._lantern.getFalloffNode(positionWorld));
        const brightness = mix(float(1), this._brightness, aboveWaterline.mul(fogLight));
        const sheen = this._sheen.getSheenNode(positionWorld);
        material.outputNode = vec4(output.rgb.mul(brightness).add(reveal).add(sheen), output.a);
        return material;
    }

    private _generateMesh(): BatchedMesh {
        const variants = RocksThreeActor._GetVariantMeshes();
        let vertexCount = 0;
        let indexCount = 0;
        for (const variant of variants) {
            vertexCount += variant.geometry.getAttribute('position').count;
            indexCount += variant.geometry.index?.count ?? 0;
        }
        const mesh = new BatchedMesh(RocksModel.maxCount, vertexCount, indexCount, this._material);
        for (const variant of variants) {
            const unitGeometry = RocksThreeActor._ToUnitGeometry(variant);
            mesh.addGeometry(unitGeometry);
            unitGeometry.dispose();
        }
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.add(mesh);
        return mesh;
    }

    public override init(): void {
        this.reset();
        super.init();
        this._isDirty = true;
        this._addCallbacks();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        RocksModel.onChange.add(this._onRocksChange);
    }

    private _removeCallbacks(): void {
        RocksModel.onChange.remove(this._onRocksChange);
    }

    private readonly _onRocksChange = (): void => {
        this._isDirty = true;
    };

    private _updateInstances(): void {
        for (let index = 0; index < RocksModel.count; index++) {
            const size = RocksModel.getSize(index);
            this._instance.position.set(RocksModel.getX(index), 0, RocksModel.getZ(index));
            this._instance.rotation.set(
                RocksModel.getTiltX(index),
                RocksModel.getRotation(index),
                RocksModel.getTiltZ(index)
            );
            this._instance.scale.set(size, RocksModel.getHeight(index), size);
            this._instance.updateMatrix();
            this._showRock(index, this._getVariant(index));
            this._mesh.setMatrixAt(index, this._instance.matrix);
        }
        for (let index = RocksModel.count; index < this._mesh.instanceCount; index++) {
            this._mesh.setVisibleAt(index, false);
        }
        this._mesh.computeBoundingSphere();
        this._isDirty = false;
    }

    private _showRock(index: number, variant: number): void {
        if (index < this._mesh.instanceCount) this._mesh.setGeometryIdAt(index, variant);
        else this._mesh.addInstance(variant);
        this._mesh.setVisibleAt(index, true);
    }

    private _getVariant(index: number): number {
        const aspect = RocksModel.getHeight(index) / RocksModel.getSize(index);
        let closestVariant = 0;
        let closestGap = Infinity;
        let candidateCount = 0;
        let variant = 0;
        for (const variantAspect of this._variantAspects) {
            const gap = RocksThreeActor._GetAspectGap(variantAspect, aspect);
            if (gap <= RocksThreeActor._MAX_ASPECT_GAP) candidateCount++;
            if (gap < closestGap) {
                closestGap = gap;
                closestVariant = variant;
            }
            variant++;
        }
        if (candidateCount === 0) return closestVariant;
        let pick = Math.floor(this._getRockRandom(index) * candidateCount);
        variant = 0;
        for (const variantAspect of this._variantAspects) {
            if (RocksThreeActor._GetAspectGap(variantAspect, aspect) <= RocksThreeActor._MAX_ASPECT_GAP) {
                if (pick === 0) return variant;
                pick--;
            }
            variant++;
        }
        return closestVariant;
    }

    private _getRockRandom(index: number): number {
        const scale = RocksThreeActor._POSITION_HASH_SCALE;
        const x = Math.round(RocksModel.getX(index) * scale);
        const z = Math.round(RocksModel.getZ(index) * scale);
        this._variantRng.reset(Rng.DeriveSeed(x, z));
        return this._variantRng.next();
    }

    public override update(dt: number): void {
        super.update(dt);
        if (this._isDirty) this._updateInstances();
    }

    public getRockMatrix(index: number, target: Matrix4): void {
        this._mesh.getMatrixAt(index, target);
    }

    public override dispose(): void {
        this._material.dispose();
        this._mesh.geometry.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        super.setupDebug(folder);
        const rocksFolder = DebugManager.getSectionFolder(DebugSectionId.ROCKS, 'Rocks');
        rocksFolder.addBinding(this._brightness, 'value', { label: 'brightness', min: 0, max: 1, step: 0.01 });
        rocksFolder.addBinding(this._revealColor, 'value', { label: 'revealColor', color: { type: 'float' } });
        rocksFolder.addBinding(this._revealIntensity, 'value', {
            label: 'revealIntensity',
            min: 0,
            max: 3,
            step: 0.01,
        });
        this._material.setupDebug(rocksFolder, 'Material');
        const detailsFolder = rocksFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._waterlineBlend, 'value', {
            label: 'waterlineBlend',
            min: 0.01,
            max: 5,
            step: 0.01,
        });
        detailsFolder.addBinding(this._revealRimStart, 'value', {
            label: 'revealRimStart',
            min: 0,
            max: 1,
            step: 0.01,
        });
    }
}

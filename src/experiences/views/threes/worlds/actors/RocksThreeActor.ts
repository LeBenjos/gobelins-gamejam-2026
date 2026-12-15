import RocksModel from '@/models/RocksModel';
import type HornThreeShader from '@/shaders/threes/HornThreeShader';
import type LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { BoxGeometry, InstancedMesh, Object3D, type Matrix4, type MeshStandardMaterialParameters } from 'three';
import {
    color,
    diffuseColor,
    float,
    interleavedGradientNoise,
    max,
    normalWorld,
    output,
    positionWorld,
    screenCoordinate,
    smoothstep,
    step,
    uv,
    vec4,
} from 'three/tsl';
import { MeshStandardNodeMaterial } from 'three/webgpu';

export default class RocksThreeActor extends ThreeActorBase {
    private static readonly _DEFAULT_MATERIAL_OPTIONS: MeshStandardMaterialParameters = {
        color: 0x5c6068,
        roughness: 0.85,
    };

    private static readonly _SINK: number = 1.8;
    private static readonly _REVEAL_COLOR: number = 0xd8e4ff;
    private static readonly _REVEAL_INTENSITY: number = 0.6;
    private static readonly _REVEAL_EDGE_START: number = 0.9;
    private static readonly _UV_CENTER: number = 0.5;
    private static readonly _REVEALED_THRESHOLD: number = 0.001;

    private readonly _horn: HornThreeShader;
    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _lantern: LanternThreeShader;
    private readonly _geometry: BoxGeometry;
    private readonly _material: MeshStandardNodeMaterial;
    private readonly _mesh: InstancedMesh;
    private readonly _instance = new Object3D();
    private _isDirty = true;

    constructor(horn: HornThreeShader, noisyFog: NoisyFogThreeShader, lantern: LanternThreeShader) {
        super();
        this._horn = horn;
        this._noisyFog = noisyFog;
        this._lantern = lantern;
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private _generateGeometry(): BoxGeometry {
        const geometry = new BoxGeometry();
        geometry.translate(0, 0.5, 0);
        return geometry;
    }

    private _generateMaterial(): MeshStandardNodeMaterial {
        const material = new MeshStandardNodeMaterial(RocksThreeActor._DEFAULT_MATERIAL_OPTIONS);
        const faceUv = uv().sub(RocksThreeActor._UV_CENTER).abs().mul(2);
        const edge = smoothstep(RocksThreeActor._REVEAL_EDGE_START, 1, max(faceUv.x, faceUv.y));
        const revealStrength = this._horn.getRevealNode(positionWorld).min(1);
        const reveal = color(RocksThreeActor._REVEAL_COLOR)
            .mul(revealStrength)
            .mul(edge)
            .mul(RocksThreeActor._REVEAL_INTENSITY);
        const isRevealed = step(RocksThreeActor._REVEALED_THRESHOLD, revealStrength);
        material.opacityNode = float(1).sub(this._noisyFog.getLostInFogNode().mul(float(1).sub(isRevealed)));
        material.alphaTestNode = interleavedGradientNoise(screenCoordinate.xy);
        material.emissiveNode = diffuseColor.rgb.mul(this._lantern.getLightNode(positionWorld, normalWorld));
        material.outputNode = output.add(vec4(reveal, 0));
        return material;
    }

    private _generateMesh(): InstancedMesh {
        const mesh = new InstancedMesh(this._geometry, this._material, RocksModel.maxCount);
        mesh.count = 0;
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
            const tiltX = RocksModel.getTiltX(index);
            const tiltZ = RocksModel.getTiltZ(index);
            const tiltLift = (size / 2) * (Math.abs(Math.sin(tiltX)) + Math.abs(Math.sin(tiltZ)));
            const sink = RocksThreeActor._SINK + tiltLift;
            this._instance.position.set(RocksModel.getX(index), -sink, RocksModel.getZ(index));
            this._instance.rotation.set(tiltX, RocksModel.getRotation(index), tiltZ);
            this._instance.scale.set(size, RocksModel.getHeight(index) + sink, size);
            this._instance.updateMatrix();
            this._mesh.setMatrixAt(index, this._instance.matrix);
        }
        this._mesh.count = RocksModel.count;
        this._mesh.instanceMatrix.needsUpdate = true;
        this._mesh.computeBoundingSphere();
        this._isDirty = false;
    }

    public override update(dt: number): void {
        super.update(dt);
        if (this._isDirty) this._updateInstances();
    }

    public getRockMatrix(index: number, target: Matrix4): void {
        this._mesh.getMatrixAt(index, target);
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        this._mesh.dispose();
        super.dispose();
    }
}

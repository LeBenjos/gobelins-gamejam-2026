import { DebugSectionId } from '@/constants/DebugSectionId';
import { ThreeLayerId } from '@/constants/ThreeLayerId';
import DebugManager from '@/managers/DebugManager';
import LighthouseModel from '@/models/LighthouseModel';
import ViewpointModel from '@/models/ViewpointModel';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import SceneDepthThreeShader from '@/shaders/threes/SceneDepthThreeShader';
import NoiseTextureUtils from '@/utils/NoiseTextureUtils';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import {
    Color,
    InstancedBufferAttribute,
    InstancedMesh,
    Matrix4,
    PlaneGeometry,
    Vector3,
    type CanvasTexture,
} from 'three';
import {
    cameraPosition,
    dot,
    float,
    instancedBufferAttribute,
    positionWorld,
    smoothstep,
    texture,
    uniform,
    uv,
    vec2,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface LighthouseMistParams {
    heightScale: number;
    distanceScale: number;
}

interface LighthouseMistLayer {
    distance: number;
    bottom: number;
    height: number;
    speed: number;
}

export default class LighthouseMistThreeActor extends ThreeActorBase {
    private static readonly _LAYERS: readonly LighthouseMistLayer[] = [
        { distance: 4, bottom: -2, height: 20, speed: 0.6 },
        { distance: 13, bottom: -2, height: 16, speed: -0.9 },
        { distance: 22, bottom: -2, height: 12, speed: 1.2 },
        { distance: 31, bottom: -2, height: 9, speed: -1.6 },
    ];
    private static readonly _WIDTH: number = 160;
    private static readonly _TEXTURE_SIZE: number = 128;
    private static readonly _TEXTURE_NOISE_SCALE: number = 8;
    private static readonly _TEXTURE_SEED: number = 7;
    private static readonly _DEFAULT_COLOR: number = 0x8c8c8c;
    private static readonly _DEFAULT_OPACITY: number = 0.7;
    private static readonly _DEFAULT_THRESHOLD: number = 0.35;
    private static readonly _DEFAULT_TOP_FADE: number = 0.45;
    private static readonly _DEFAULT_AMBIENT: number = 0.15;
    private static readonly _DEFAULT_BACKLIGHT: number = 1;
    private static readonly _DEFAULT_BACKLIGHT_SHARPNESS: number = 12;
    private static readonly _DEFAULT_SOFT_DISTANCE: number = 3;
    private static readonly _DEFAULT_SHAPE_TILE_WIDTH: number = 90;
    private static readonly _DEFAULT_SHAPE_TILE_HEIGHT: number = 24;
    private static readonly _DEFAULT_DETAIL_TILE_WIDTH: number = 30;
    private static readonly _DEFAULT_DETAIL_TILE_HEIGHT: number = 8;
    private static readonly _DEFAULT_DETAIL_SPEED_RATIO: number = 1.8;
    private static readonly _DEFAULT_DETAIL_BOOST: number = 0.5;
    private static readonly _DEFAULT_EDGE_FADE: number = 0.2;
    private static readonly _DEFAULT_SPEED_SCALE: number = 1;
    private static readonly _DEFAULT_PARAMS: LighthouseMistParams = {
        heightScale: 1,
        distanceScale: 1,
    };

    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _params: LighthouseMistParams = { ...LighthouseMistThreeActor._DEFAULT_PARAMS };
    private readonly _color: UniformNode<'color', Color> = uniform(new Color(LighthouseMistThreeActor._DEFAULT_COLOR));
    private readonly _opacity: UniformNode<'float', number> = uniform(LighthouseMistThreeActor._DEFAULT_OPACITY);
    private readonly _threshold: UniformNode<'float', number> = uniform(LighthouseMistThreeActor._DEFAULT_THRESHOLD);
    private readonly _topFade: UniformNode<'float', number> = uniform(LighthouseMistThreeActor._DEFAULT_TOP_FADE);
    private readonly _ambient: UniformNode<'float', number> = uniform(LighthouseMistThreeActor._DEFAULT_AMBIENT);
    private readonly _backlight: UniformNode<'float', number> = uniform(LighthouseMistThreeActor._DEFAULT_BACKLIGHT);
    private readonly _backlightSharpness: UniformNode<'float', number> = uniform(
        LighthouseMistThreeActor._DEFAULT_BACKLIGHT_SHARPNESS
    );
    private readonly _softDistance: UniformNode<'float', number> = uniform(
        LighthouseMistThreeActor._DEFAULT_SOFT_DISTANCE
    );
    private readonly _shapeTileWidth: UniformNode<'float', number> = uniform(
        LighthouseMistThreeActor._DEFAULT_SHAPE_TILE_WIDTH
    );
    private readonly _shapeTileHeight: UniformNode<'float', number> = uniform(
        LighthouseMistThreeActor._DEFAULT_SHAPE_TILE_HEIGHT
    );
    private readonly _detailTileWidth: UniformNode<'float', number> = uniform(
        LighthouseMistThreeActor._DEFAULT_DETAIL_TILE_WIDTH
    );
    private readonly _detailTileHeight: UniformNode<'float', number> = uniform(
        LighthouseMistThreeActor._DEFAULT_DETAIL_TILE_HEIGHT
    );
    private readonly _detailSpeedRatio: UniformNode<'float', number> = uniform(
        LighthouseMistThreeActor._DEFAULT_DETAIL_SPEED_RATIO
    );
    private readonly _detailBoost: UniformNode<'float', number> = uniform(
        LighthouseMistThreeActor._DEFAULT_DETAIL_BOOST
    );
    private readonly _edgeFade: UniformNode<'float', number> = uniform(LighthouseMistThreeActor._DEFAULT_EDGE_FADE);
    private readonly _speedScale: UniformNode<'float', number> = uniform(LighthouseMistThreeActor._DEFAULT_SPEED_SCALE);
    private readonly _time: UniformNode<'float', number> = uniform(0);
    private readonly _lanternPosition: UniformNode<'vec3', Vector3> = uniform(new Vector3());
    private readonly _speeds = new InstancedBufferAttribute(
        Float32Array.from(LighthouseMistThreeActor._LAYERS, (layer) => layer.speed),
        1
    );
    private readonly _offsets = new InstancedBufferAttribute(
        Float32Array.from(LighthouseMistThreeActor._LAYERS, () => Math.random()),
        1
    );
    private readonly _layoutMatrix = new Matrix4();
    private readonly _texture: CanvasTexture;
    private readonly _geometry: PlaneGeometry;
    private readonly _material: MeshBasicNodeMaterial;
    private readonly _mesh: InstancedMesh;

    constructor(noisyFog: NoisyFogThreeShader) {
        super();
        this._noisyFog = noisyFog;
        this._texture = this._generateTexture();
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
        this._applyLayout();
    }

    private _generateTexture(): CanvasTexture {
        return NoiseTextureUtils.CreateNoise(
            LighthouseMistThreeActor._TEXTURE_SIZE,
            LighthouseMistThreeActor._TEXTURE_NOISE_SCALE,
            LighthouseMistThreeActor._TEXTURE_SEED
        );
    }

    private _generateGeometry(): PlaneGeometry {
        return new PlaneGeometry(1, 1).translate(0, 0.5, 0);
    }

    private _generateMaterial(): MeshBasicNodeMaterial {
        const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
        material.colorNode = this._generateColorNode();
        material.opacityNode = this._generateOpacityNode();
        return material;
    }

    private _generateColorNode(): Node<'vec3'> {
        const viewDirection = positionWorld.sub(cameraPosition).normalize();
        const lanternDirection = this._lanternPosition.sub(cameraPosition).normalize();
        const backlight = dot(viewDirection, lanternDirection)
            .max(0)
            .pow(this._backlightSharpness)
            .mul(this._backlight);
        return this._color
            .mul(this._ambient)
            .add(this._noisyFog.glowColorNode.mul(backlight))
            .add(this._noisyFog.flashNode);
    }

    private _generateOpacityNode(): Node<'float'> {
        const speed = instancedBufferAttribute<'float'>(this._speeds, 'float');
        const offset = instancedBufferAttribute<'float'>(this._offsets, 'float');
        const drift = this._time.mul(speed).mul(this._speedScale);
        const along = uv().x.mul(LighthouseMistThreeActor._WIDTH);
        const shapeUv = vec2(
            along.add(drift).div(this._shapeTileWidth),
            positionWorld.y.div(this._shapeTileHeight)
        ).add(offset);
        const detailUv = vec2(
            along.add(drift.mul(this._detailSpeedRatio)).div(this._detailTileWidth),
            positionWorld.y.div(this._detailTileHeight)
        ).add(offset);
        const noise = texture(this._texture, shapeUv).r.mul(texture(this._texture, detailUv).r.add(this._detailBoost));
        const density = smoothstep(this._threshold, float(1), noise);
        const edges = smoothstep(0, this._edgeFade, uv().x).mul(smoothstep(1, float(1).sub(this._edgeFade), uv().x));
        const vertical = float(1).sub(smoothstep(float(1).sub(this._topFade), float(1), uv().y));
        const softness = SceneDepthThreeShader.getGapNode().div(this._softDistance).clamp(0, 1);
        return density.mul(edges).mul(vertical).mul(softness).mul(this._opacity);
    }

    private _generateMesh(): InstancedMesh {
        const mesh = new InstancedMesh(this._geometry, this._material, LighthouseMistThreeActor._LAYERS.length);
        mesh.frustumCulled = false;
        mesh.layers.set(ThreeLayerId.SOFT);
        this.add(mesh);
        return mesh;
    }

    private _applyLayout(): void {
        const { heightScale, distanceScale } = this._params;
        LighthouseMistThreeActor._LAYERS.forEach((layer, index) => {
            this._layoutMatrix
                .makeScale(LighthouseMistThreeActor._WIDTH, layer.height * heightScale, 1)
                .setPosition(0, layer.bottom, layer.distance * distanceScale);
            this._mesh.setMatrixAt(index, this._layoutMatrix);
        });
        this._mesh.instanceMatrix.needsUpdate = true;
    }

    public override init(): void {
        this.reset();
        super.init();
        this._lanternPosition.value.set(LighthouseModel.x, LighthouseModel.lightHeight, LighthouseModel.z);
        this.position.set(LighthouseModel.x, 0, LighthouseModel.z);
    }

    public override reset(): void {
        super.reset();
    }

    public override update(dt: number): void {
        super.update(dt);
        this._mesh.visible = ViewpointModel.isOnLighthouse;
        if (!this._mesh.visible) return;
        this._time.value += dt;
        this.rotation.y = Math.atan2(ViewpointModel.x - LighthouseModel.x, ViewpointModel.z - LighthouseModel.z);
    }

    public override dispose(): void {
        this._texture.dispose();
        this._geometry.dispose();
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        super.setupDebug(folder);
        const mistFolder = DebugManager.getSectionFolder(DebugSectionId.MENU, 'Mist around the lighthouse');
        mistFolder.addBinding(this._color, 'value', { label: 'color', color: { type: 'float' } });
        mistFolder.addBinding(this._opacity, 'value', { label: 'opacity', min: 0, max: 1, step: 0.01 });
        mistFolder.addBinding(this._ambient, 'value', { label: 'ambient', min: 0, max: 1, step: 0.01 });
        mistFolder.addBinding(this._backlight, 'value', { label: 'backlight', min: 0, max: 5, step: 0.05 });
        mistFolder
            .addBinding(this._params, 'heightScale', { min: 0.1, max: 3, step: 0.05 })
            .on('change', () => this._applyLayout());
        mistFolder
            .addBinding(this._params, 'distanceScale', { min: 0.1, max: 3, step: 0.05 })
            .on('change', () => this._applyLayout());
        mistFolder.addBinding(this._speedScale, 'value', { label: 'speedScale', min: 0, max: 5, step: 0.05 });
        const detailsFolder = mistFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._threshold, 'value', { label: 'threshold', min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._topFade, 'value', { label: 'topFade', min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._backlightSharpness, 'value', {
            label: 'backlightSharpness',
            min: 1,
            max: 100,
            step: 1,
        });
        detailsFolder.addBinding(this._softDistance, 'value', { label: 'softDistance', min: 0.1, max: 10, step: 0.1 });
        detailsFolder.addBinding(this._edgeFade, 'value', { label: 'edgeFade', min: 0, max: 0.5, step: 0.01 });
        detailsFolder.addBinding(this._detailBoost, 'value', { label: 'detailBoost', min: 0, max: 2, step: 0.01 });
        detailsFolder.addBinding(this._detailSpeedRatio, 'value', {
            label: 'detailSpeedRatio',
            min: 0,
            max: 5,
            step: 0.05,
        });
        detailsFolder.addBinding(this._shapeTileWidth, 'value', {
            label: 'shapeTileWidth',
            min: 5,
            max: 300,
            step: 1,
        });
        detailsFolder.addBinding(this._shapeTileHeight, 'value', {
            label: 'shapeTileHeight',
            min: 2,
            max: 100,
            step: 1,
        });
        detailsFolder.addBinding(this._detailTileWidth, 'value', {
            label: 'detailTileWidth',
            min: 2,
            max: 150,
            step: 1,
        });
        detailsFolder.addBinding(this._detailTileHeight, 'value', {
            label: 'detailTileHeight',
            min: 1,
            max: 50,
            step: 1,
        });
    }
}

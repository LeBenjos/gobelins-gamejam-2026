import TickerManager from '@/managers/TickerManager';
import BoatModel from '@/models/BoatModel';
import LighthouseModel from '@/models/LighthouseModel';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { BackSide, Color, Mesh, SphereGeometry, Vector3 } from 'three';
import { dot, mix, positionLocal, smoothstep, uniform, vec3 } from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface SkyParams {
    horizonHeight: number;
    glowStrength: number;
    glowSharpness: number;
    glowHeight: number;
}

export default class SkyThreeActor extends ThreeActorBase {
    private static readonly _RADIUS: number = 1000;
    private static readonly _WIDTH_SEGMENTS: number = 32;
    private static readonly _HEIGHT_SEGMENTS: number = 16;
    private static readonly _RENDER_ORDER: number = -1;
    private static readonly _NOISE_SPREAD: number = 3;
    private static readonly _NOISE_HORIZON_FLATTENING: number = 0.25;
    private static readonly _NOISE_DRIFT: number = 0.04;
    private static readonly _HORIZON_EDGE_BELOW: number = -0.01;
    private static readonly _HORIZON_EDGE_ABOVE: number = 0.04;
    private static readonly _DEFAULT_TOP_COLOR: number = 0x040404;
    private static readonly _DEFAULT_HORIZON_COLOR: number = 0x060606;
    private static readonly _DEFAULT_GLOW_COLOR: number = 0xff1408;
    private static readonly _DEFAULT_PARAMS: SkyParams = {
        horizonHeight: 0.38,
        glowStrength: 0.3,
        glowSharpness: 40,
        glowHeight: 30,
    };

    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _params: SkyParams = { ...SkyThreeActor._DEFAULT_PARAMS };
    private readonly _time: UniformNode<'float', number> = uniform(0);
    private readonly _topColor: UniformNode<'color', Color> = uniform(new Color(SkyThreeActor._DEFAULT_TOP_COLOR));
    private readonly _horizonColor: UniformNode<'color', Color> = uniform(
        new Color(SkyThreeActor._DEFAULT_HORIZON_COLOR)
    );
    private readonly _glowColor: UniformNode<'color', Color> = uniform(new Color(SkyThreeActor._DEFAULT_GLOW_COLOR));
    private readonly _horizonHeight: UniformNode<'float', number> = uniform(
        SkyThreeActor._DEFAULT_PARAMS.horizonHeight
    );
    private readonly _glowStrength: UniformNode<'float', number> = uniform(SkyThreeActor._DEFAULT_PARAMS.glowStrength);
    private readonly _glowSharpness: UniformNode<'float', number> = uniform(
        SkyThreeActor._DEFAULT_PARAMS.glowSharpness
    );
    private readonly _glowDirection: UniformNode<'vec3', Vector3> = uniform(new Vector3(0, 0, 1));
    private readonly _geometry: SphereGeometry;
    private readonly _material: MeshBasicNodeMaterial;
    private readonly _mesh: Mesh;

    constructor(noisyFog: NoisyFogThreeShader) {
        super();
        this._noisyFog = noisyFog;
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private _generateGeometry(): SphereGeometry {
        return new SphereGeometry(1, SkyThreeActor._WIDTH_SEGMENTS, SkyThreeActor._HEIGHT_SEGMENTS);
    }

    private _generateColorNode(): Node<'vec3'> {
        const direction = positionLocal.normalize();
        const noisePosition = vec3(
            direction.xz
                .mul(SkyThreeActor._NOISE_SPREAD)
                .div(direction.y.abs().add(SkyThreeActor._NOISE_HORIZON_FLATTENING)),
            0
        ).add(vec3(this._time.mul(SkyThreeActor._NOISE_DRIFT), 0, 0));
        const noise = this._noisyFog.getNoiseNode(noisePosition);
        const sky = mix(
            this._horizonColor.mul(noise.mul(0.5).add(0.8)),
            this._topColor,
            smoothstep(0, this._horizonHeight, direction.y)
        );
        const above = smoothstep(SkyThreeActor._HORIZON_EDGE_BELOW, SkyThreeActor._HORIZON_EDGE_ABOVE, direction.y);
        const glow = this._glowColor
            .mul(this._glowStrength)
            .mul(dot(direction, this._glowDirection).max(0).pow(this._glowSharpness))
            .mul(noise.mul(0.6).add(0.4))
            .mul(above);
        return mix(this._noisyFog.colorNode, sky, above).add(glow);
    }

    private _generateMaterial(): MeshBasicNodeMaterial {
        const material = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false, fog: false });
        material.colorNode = this._generateColorNode();
        return material;
    }

    private _generateMesh(): Mesh {
        const mesh = new Mesh(this._geometry, this._material);
        mesh.scale.setScalar(SkyThreeActor._RADIUS);
        mesh.renderOrder = SkyThreeActor._RENDER_ORDER;
        mesh.frustumCulled = false;
        this.add(mesh);
        return mesh;
    }

    public override update(dt: number): void {
        super.update(dt);
        this._time.value = TickerManager.elapsedTime;
        this._mesh.position.set(BoatModel.x, 0, BoatModel.z);
        this._glowDirection.value
            .set(LighthouseModel.x - BoatModel.x, this._params.glowHeight, LighthouseModel.z - BoatModel.z)
            .normalize();
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const skyFolder = folder.addFolder({ title: 'Sky', expanded: false });
        super.setupDebug(skyFolder);
        skyFolder.addBinding(this._topColor, 'value', { label: 'topColor', color: { type: 'float' } });
        skyFolder.addBinding(this._horizonColor, 'value', { label: 'horizonColor', color: { type: 'float' } });
        skyFolder.addBinding(this._glowColor, 'value', { label: 'glowColor', color: { type: 'float' } });
        skyFolder.addBinding(this._horizonHeight, 'value', { label: 'horizonHeight', min: 0.01, max: 1, step: 0.01 });
        skyFolder.addBinding(this._glowStrength, 'value', { label: 'glowStrength', min: 0, max: 2, step: 0.01 });
        skyFolder.addBinding(this._glowSharpness, 'value', { label: 'glowSharpness', min: 1, max: 200, step: 1 });
        skyFolder.addBinding(this._params, 'glowHeight', { min: 0, max: 200, step: 1 });
    }
}

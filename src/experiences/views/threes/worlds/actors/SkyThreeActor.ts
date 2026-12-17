import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import ViewpointModel from '@/models/ViewpointModel';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { BackSide, Color, Mesh, SphereGeometry } from 'three';
import { float, mix, smoothstep, uniform } from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export default class SkyThreeActor extends ThreeActorBase {
    private static readonly _RADIUS: number = 1000;
    private static readonly _WIDTH_SEGMENTS: number = 32;
    private static readonly _HEIGHT_SEGMENTS: number = 16;
    private static readonly _RENDER_ORDER: number = 1;
    private static readonly _DEFAULT_TOP_COLOR: number = 0x040404;
    private static readonly _DEFAULT_HORIZON_COLOR: number = 0x060606;
    private static readonly _DEFAULT_HORIZON_HEIGHT: number = 0.38;

    private readonly _noisyFog: NoisyFogThreeShader;
    private readonly _topColor: UniformNode<'color', Color> = uniform(new Color(SkyThreeActor._DEFAULT_TOP_COLOR));
    private readonly _horizonColor: UniformNode<'color', Color> = uniform(
        new Color(SkyThreeActor._DEFAULT_HORIZON_COLOR)
    );
    private readonly _horizonHeight: UniformNode<'float', number> = uniform(SkyThreeActor._DEFAULT_HORIZON_HEIGHT);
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
        const direction = this._noisyFog.getViewDirectionNode();
        const sky = mix(this._horizonColor, this._topColor, smoothstep(0, this._horizonHeight, direction.y));
        const above = this._noisyFog.getAboveHorizonNode(direction).mul(float(1).sub(this._noisyFog.fogZoneWeightNode));
        return mix(this._noisyFog.colorNode, sky, above)
            .add(this._noisyFog.getGlowNode(direction))
            .add(this._noisyFog.flashNode);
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
        this._mesh.position.set(ViewpointModel.x, 0, ViewpointModel.z);
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const skyFolder = folder.addFolder({ title: 'Sky', expanded: false });
        super.setupDebug(skyFolder);
        const sectionFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Sky');
        sectionFolder.addBinding(this._topColor, 'value', { label: 'topColor', color: { type: 'float' } });
        sectionFolder.addBinding(this._horizonColor, 'value', { label: 'horizonColor', color: { type: 'float' } });
        const detailsFolder = sectionFolder.addFolder({ title: 'Sky details', expanded: false });
        detailsFolder.addBinding(this._horizonHeight, 'value', {
            label: 'horizonHeight',
            min: 0.01,
            max: 1,
            step: 0.01,
        });
    }
}

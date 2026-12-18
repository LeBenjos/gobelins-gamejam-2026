import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import BoatModel from '@/models/BoatModel';
import type FoamThreeShader from '@/shaders/threes/FoamThreeShader';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { AdditiveBlending, InstancedMesh, MathUtils, Matrix4, PlaneGeometry, Vector3 } from 'three';
import { abs, float, max, min, normalize, renderGroup, select, smoothstep, uniform, uv, vec2 } from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export default class BoatHullFoamThreeActor extends ThreeActorBase {
    private static readonly _SEGMENTS: number = 12;
    private static readonly _DEFAULT_HALF_LENGTH: number = 1.37;
    private static readonly _DEFAULT_HALF_WIDTH: number = 0.56;
    private static readonly _DEFAULT_BOW_LENGTH: number = 1.15;
    private static readonly _DEFAULT_MARGIN: number = 0.25;
    private static readonly _DEFAULT_STERN_TRAIL: number = 2.5;

    private readonly _foam: FoamThreeShader;
    private readonly _halfLength: UniformNode<'float', number> = uniform(BoatHullFoamThreeActor._DEFAULT_HALF_LENGTH);
    private readonly _halfWidth: UniformNode<'float', number> = uniform(BoatHullFoamThreeActor._DEFAULT_HALF_WIDTH);
    private readonly _bowLength: UniformNode<'float', number> = uniform(BoatHullFoamThreeActor._DEFAULT_BOW_LENGTH);
    private readonly _margin: UniformNode<'float', number> = uniform(BoatHullFoamThreeActor._DEFAULT_MARGIN);
    private readonly _sternTrail: UniformNode<'float', number> = uniform(BoatHullFoamThreeActor._DEFAULT_STERN_TRAIL);
    private readonly _speedRatio: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _geometry: PlaneGeometry;
    private readonly _material: MeshBasicNodeMaterial;
    private readonly _mesh: InstancedMesh;
    private readonly _matrix = new Matrix4();
    private readonly _scale = new Vector3();

    constructor(foam: FoamThreeShader) {
        super();
        this._foam = foam;
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private _generateGeometry(): PlaneGeometry {
        const geometry = new PlaneGeometry(2, 2, BoatHullFoamThreeActor._SEGMENTS, BoatHullFoamThreeActor._SEGMENTS);
        geometry.rotateX(-Math.PI / 2);
        return geometry;
    }

    private _generateMaterial(): MeshBasicNodeMaterial {
        const material = new MeshBasicNodeMaterial({
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            fog: false,
        });
        material.positionNode = this._foam.getPositionNode();
        material.colorNode = this._foam.getColorNode();
        material.opacityNode = this._foam.getOpacityNode(this._generateHullNode());
        return material;
    }

    private _generateHullNode(): Node<'float'> {
        const extent = vec2(
            this._halfWidth.add(this._margin),
            this._halfLength.add(this._margin).add(this._sternTrail)
        );
        const centered = uv().mul(2).sub(1).mul(extent);
        const position = vec2(abs(centered.x), this._generateStretchedAlongNode(centered.y.negate()));
        const outside = min(this._generateSternNode(position), this._generateBowNode(position));
        return float(1).sub(smoothstep(0, this._margin, outside));
    }

    private _generateStretchedAlongNode(along: Node<'float'>): Node<'float'> {
        const behind = max(this._halfLength.negate().sub(along), 0);
        const falloff = this._margin.add(this._sternTrail.mul(this._speedRatio));
        return along.add(behind).sub(behind.mul(this._margin).div(falloff));
    }

    private _generateSternNode(position: Node<'vec2'>): Node<'float'> {
        const halfSpan = this._halfLength.mul(2).sub(this._bowLength).mul(0.5);
        const center = vec2(0, this._bowLength.mul(-0.5));
        const outside = abs(position.sub(center)).sub(vec2(this._halfWidth, halfSpan));
        return max(outside, 0)
            .length()
            .add(min(max(outside.x, outside.y), 0));
    }

    private _generateBowNode(position: Node<'vec2'>): Node<'float'> {
        const width = this._halfWidth;
        const length = this._bowLength;
        const radius = width.mul(width).add(length.mul(length)).div(width.mul(2));
        const center = vec2(width.sub(radius), this._halfLength.sub(length));
        const offset = position.sub(center);
        const isPastTip = center.x.add(normalize(offset).x.mul(radius)).lessThan(0);
        const tipDistance = position.sub(vec2(0, this._halfLength)).length();
        return select(isPastTip, tipDistance, offset.length().sub(radius));
    }

    private _generateMesh(): InstancedMesh {
        const mesh = new InstancedMesh(this._geometry, this._material, 1);
        mesh.frustumCulled = false;
        this.add(mesh);
        return mesh;
    }

    private _followBoat(): void {
        const margin = this._margin.value;
        this._scale.set(this._halfWidth.value + margin, 1, this._halfLength.value + margin + this._sternTrail.value);
        this._matrix.makeRotationY(BoatModel.heading).scale(this._scale).setPosition(BoatModel.x, 0, BoatModel.z);
        this._mesh.setMatrixAt(0, this._matrix);
        this._mesh.instanceMatrix.needsUpdate = true;
    }

    public override update(dt: number): void {
        super.update(dt);
        const isFloating = BoatModel.sinkProgress <= 0;
        this._mesh.count = isFloating ? 1 : 0;
        if (!isFloating) return;
        this._speedRatio.value = MathUtils.clamp(BoatModel.speed / BoatModel.maxSpeed, 0, 1);
        this._followBoat();
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        this._mesh.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        super.setupDebug(folder);
        const hullFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Hull foam');
        hullFolder.addBinding(this._halfLength, 'value', { label: 'halfLength', min: 0.1, max: 4, step: 0.01 });
        hullFolder.addBinding(this._halfWidth, 'value', { label: 'halfWidth', min: 0.1, max: 2, step: 0.01 });
        hullFolder.addBinding(this._bowLength, 'value', { label: 'bowLength', min: 0.1, max: 2.5, step: 0.01 });
        hullFolder.addBinding(this._margin, 'value', { label: 'margin', min: 0.05, max: 2, step: 0.05 });
        hullFolder.addBinding(this._sternTrail, 'value', { label: 'sternTrail', min: 0, max: 8, step: 0.1 });
    }
}

import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import BoatModel from '@/models/BoatModel';
import type FoamThreeShader from '@/shaders/threes/FoamThreeShader';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { AdditiveBlending, InstancedMesh, Matrix4, PlaneGeometry } from 'three';
import { abs, float, max, renderGroup, sin, smoothstep, step, uniform, uv } from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export default class BoatSinkFoamThreeActor extends ThreeActorBase {
    private static readonly _SEGMENTS: number = 24;
    private static readonly _UNSNAPPED_AGE: number = -1;
    private static readonly _DEFAULT_REACH: number = 7;
    private static readonly _DEFAULT_PATCH_START_RATIO: number = 0.4;
    private static readonly _DEFAULT_PATCH_CORE_RATIO: number = 0.4;
    private static readonly _DEFAULT_RING_SOLIDITY: number = 1.8;
    private static readonly _DEFAULT_PATCH_SIZE: number = 2.4;
    private static readonly _DEFAULT_PATCH_GROWTH: number = 2;
    private static readonly _DEFAULT_RIPPLE_SPACING: number = 0.9;
    private static readonly _DEFAULT_RIPPLE_SPEED: number = 1.4;
    private static readonly _DEFAULT_RIPPLE_SHARPNESS: number = 0.18;
    private static readonly _DEFAULT_RIPPLE_REACH: number = 6;
    private static readonly _DEFAULT_RIPPLE_DURATION: number = 4;
    private static readonly _DEFAULT_SHOCK_SPEED: number = 3;
    private static readonly _DEFAULT_SHOCK_WIDTH: number = 0.6;
    private static readonly _DEFAULT_SHOCK_DURATION: number = 2;

    private readonly _foam: FoamThreeShader;
    private readonly _age: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _snapAge: UniformNode<'float', number> = uniform(BoatSinkFoamThreeActor._UNSNAPPED_AGE).setGroup(
        renderGroup
    );
    private readonly _reach: UniformNode<'float', number> = uniform(BoatSinkFoamThreeActor._DEFAULT_REACH).setGroup(
        renderGroup
    );
    private readonly _patchStartRatio: UniformNode<'float', number> = uniform(
        BoatSinkFoamThreeActor._DEFAULT_PATCH_START_RATIO
    );
    private readonly _patchCoreRatio: UniformNode<'float', number> = uniform(
        BoatSinkFoamThreeActor._DEFAULT_PATCH_CORE_RATIO
    );
    private readonly _ringSolidity: UniformNode<'float', number> = uniform(
        BoatSinkFoamThreeActor._DEFAULT_RING_SOLIDITY
    );
    private readonly _patchSize: UniformNode<'float', number> = uniform(BoatSinkFoamThreeActor._DEFAULT_PATCH_SIZE);
    private readonly _patchGrowth: UniformNode<'float', number> = uniform(BoatSinkFoamThreeActor._DEFAULT_PATCH_GROWTH);
    private readonly _rippleSpacing: UniformNode<'float', number> = uniform(
        BoatSinkFoamThreeActor._DEFAULT_RIPPLE_SPACING
    );
    private readonly _rippleSpeed: UniformNode<'float', number> = uniform(BoatSinkFoamThreeActor._DEFAULT_RIPPLE_SPEED);
    private readonly _rippleSharpness: UniformNode<'float', number> = uniform(
        BoatSinkFoamThreeActor._DEFAULT_RIPPLE_SHARPNESS
    );
    private readonly _rippleReach: UniformNode<'float', number> = uniform(BoatSinkFoamThreeActor._DEFAULT_RIPPLE_REACH);
    private readonly _rippleDuration: UniformNode<'float', number> = uniform(
        BoatSinkFoamThreeActor._DEFAULT_RIPPLE_DURATION
    );
    private readonly _shockSpeed: UniformNode<'float', number> = uniform(BoatSinkFoamThreeActor._DEFAULT_SHOCK_SPEED);
    private readonly _shockWidth: UniformNode<'float', number> = uniform(BoatSinkFoamThreeActor._DEFAULT_SHOCK_WIDTH);
    private readonly _shockDuration: UniformNode<'float', number> = uniform(
        BoatSinkFoamThreeActor._DEFAULT_SHOCK_DURATION
    );
    private readonly _geometry: PlaneGeometry;
    private readonly _material: MeshBasicNodeMaterial;
    private readonly _mesh: InstancedMesh;
    private readonly _matrix = new Matrix4();

    constructor(foam: FoamThreeShader) {
        super();
        this._foam = foam;
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private _generateGeometry(): PlaneGeometry {
        const geometry = new PlaneGeometry(2, 2, BoatSinkFoamThreeActor._SEGMENTS, BoatSinkFoamThreeActor._SEGMENTS);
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
        material.opacityNode = this._foam.getOpacityNode(this._generateMaskNode());
        return material;
    }

    private _generateMaskNode(): Node<'float'> {
        const distance = uv().mul(2).sub(1).length().mul(this._reach);
        const rings = max(this._generateRipplesNode(distance), this._generateShockNode(distance));
        return max(this._generatePatchNode(distance), rings.mul(this._ringSolidity));
    }

    private _generatePatchNode(distance: Node<'float'>): Node<'float'> {
        const startRatio = this._patchStartRatio;
        const growth = smoothstep(0, this._patchGrowth, this._age).mul(float(1).sub(startRatio)).add(startRatio);
        const radius = this._patchSize.mul(growth);
        return float(1).sub(smoothstep(radius.mul(this._patchCoreRatio), radius, distance));
    }

    private _generateRipplesNode(distance: Node<'float'>): Node<'float'> {
        const emittedAt = this._age.sub(distance.div(this._rippleSpeed));
        const phase = emittedAt.mul(this._rippleSpeed).div(this._rippleSpacing);
        const wave = sin(phase.mul(Math.PI * 2))
            .mul(0.5)
            .add(0.5);
        const crest = smoothstep(float(1).sub(this._rippleSharpness), 1, wave);
        const strength = float(1).sub(smoothstep(0, this._rippleDuration, emittedAt));
        const fade = float(1).sub(smoothstep(0, this._rippleReach, distance));
        return crest.mul(strength).mul(fade).mul(step(0, emittedAt));
    }

    private _generateShockNode(distance: Node<'float'>): Node<'float'> {
        const radius = this._snapAge.mul(this._shockSpeed);
        const band = float(1).sub(smoothstep(0, this._shockWidth, abs(distance.sub(radius))));
        const fade = float(1).sub(smoothstep(0, this._shockDuration, this._snapAge));
        return band.mul(fade).mul(step(0, this._snapAge));
    }

    private _generateMesh(): InstancedMesh {
        const mesh = new InstancedMesh(this._geometry, this._material, 1);
        mesh.frustumCulled = false;
        mesh.count = 0;
        this.add(mesh);
        return mesh;
    }

    public override init(): void {
        this.reset();
        super.init();
        this._addCallbacks();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
        this._clear();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        BoatModel.onReset.add(this._onBoatReset);
        BoatModel.onSnap.add(this._onBoatSnap);
    }

    private _removeCallbacks(): void {
        BoatModel.onReset.remove(this._onBoatReset);
        BoatModel.onSnap.remove(this._onBoatSnap);
    }

    private readonly _onBoatReset = (): void => {
        this._clear();
    };

    private readonly _onBoatSnap = (): void => {
        this._snapAge.value = 0;
    };

    private _clear(): void {
        this._age.value = 0;
        this._snapAge.value = BoatSinkFoamThreeActor._UNSNAPPED_AGE;
        this._mesh.count = 0;
    }

    private _followBoat(): void {
        const reach = this._reach.value;
        this._matrix.makeScale(reach, 1, reach).setPosition(BoatModel.x, 0, BoatModel.z);
        this._mesh.setMatrixAt(0, this._matrix);
        this._mesh.instanceMatrix.needsUpdate = true;
    }

    public override update(dt: number): void {
        super.update(dt);
        const isSinking = BoatModel.sinkProgress > 0;
        this._mesh.count = isSinking ? 1 : 0;
        if (!isSinking) return;
        this._age.value += dt;
        if (this._snapAge.value >= 0) this._snapAge.value += dt;
        this._followBoat();
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        this._mesh.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const foamFolder = folder.addFolder({ title: 'Boat Sink Foam', expanded: false });
        super.setupDebug(foamFolder);
        this._setupFoamDebug(DebugManager.getSectionFolder(DebugSectionId.SHIPWRECK, 'Foam around the wreck'));
    }

    private _setupFoamDebug(folder: FolderApi): void {
        folder.addBinding(this._reach, 'value', { label: 'reach', min: 1, max: 20, step: 0.1 });
        folder.addBinding(this._patchSize, 'value', { label: 'patchSize', min: 0, max: 6, step: 0.05 });
        folder.addBinding(this._rippleReach, 'value', { label: 'rippleReach', min: 0, max: 7, step: 0.1 });
        folder.addBinding(this._shockSpeed, 'value', { label: 'shockSpeed', min: 0, max: 10, step: 0.1 });
        const detailsFolder = folder.addFolder({ title: 'Foam details', expanded: false });
        detailsFolder.addBinding(this._ringSolidity, 'value', { label: 'ringSolidity', min: 0, max: 4, step: 0.05 });
        detailsFolder.addBinding(this._patchStartRatio, 'value', {
            label: 'patchStartRatio',
            min: 0,
            max: 1,
            step: 0.01,
        });
        detailsFolder.addBinding(this._patchCoreRatio, 'value', {
            label: 'patchCoreRatio',
            min: 0,
            max: 1,
            step: 0.01,
        });
        detailsFolder.addBinding(this._patchGrowth, 'value', { label: 'patchGrowth', min: 0.1, max: 6, step: 0.1 });
        detailsFolder.addBinding(this._rippleSpacing, 'value', {
            label: 'rippleSpacing',
            min: 0.1,
            max: 3,
            step: 0.05,
        });
        detailsFolder.addBinding(this._rippleSpeed, 'value', { label: 'rippleSpeed', min: 0, max: 6, step: 0.05 });
        detailsFolder.addBinding(this._rippleSharpness, 'value', {
            label: 'rippleSharpness',
            min: 0.01,
            max: 1,
            step: 0.01,
        });
        detailsFolder.addBinding(this._rippleDuration, 'value', {
            label: 'rippleDuration',
            min: 0.1,
            max: 10,
            step: 0.1,
        });
        detailsFolder.addBinding(this._shockWidth, 'value', { label: 'shockWidth', min: 0.05, max: 2, step: 0.05 });
        detailsFolder.addBinding(this._shockDuration, 'value', {
            label: 'shockDuration',
            min: 0.1,
            max: 5,
            step: 0.1,
        });
    }
}

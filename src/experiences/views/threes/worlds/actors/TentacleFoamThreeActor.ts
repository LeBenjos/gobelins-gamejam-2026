import { DebugSectionId } from '@/constants/DebugSectionId';
import { TentaclePhase } from '@/constants/TentaclePhase';
import DebugManager from '@/managers/DebugManager';
import StormModel from '@/models/StormModel';
import TentaclesModel, { type Tentacle } from '@/models/TentaclesModel';
import type FoamThreeShader from '@/shaders/threes/FoamThreeShader';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { AdditiveBlending, InstancedMesh, MathUtils, Matrix4, PlaneGeometry, Vector3, Vector4 } from 'three';
import { abs, float, instanceIndex, max, sin, smoothstep, step, uniform, uniformArray, uv, varying } from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, type UniformArrayNode, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface TentacleFoamParams {
    collarReach: number;
    collarRadius: number;
    collarResponse: number;
    slamAlong: number;
    slamLength: number;
    slamWidth: number;
    slamStartRadius: number;
    slamEndRadius: number;
    slamGrowth: number;
    slamDuration: number;
    shockSpeed: number;
    glow: number;
    flashGlow: number;
}

interface SlamFoam {
    x: number;
    z: number;
    heading: number;
    age: number;
}

export default class TentacleFoamThreeActor extends ThreeActorBase {
    private static readonly _SEGMENTS: number = 12;
    private static readonly _UNUSED_AGE: number = -1;
    private static readonly _NO_SHOCK: number = -1;
    private static readonly _MIN_STRENGTH: number = 0.001;
    private static readonly _UP: Vector3 = new Vector3(0, 1, 0);
    private static readonly _DEFAULT_RIPPLE_SPACING: number = 1.4;
    private static readonly _DEFAULT_RIPPLE_SPEED: number = 1.6;
    private static readonly _DEFAULT_RIPPLE_SHARPNESS: number = 0.25;
    private static readonly _DEFAULT_CORE_RATIO: number = 0.35;
    private static readonly _DEFAULT_SHOCK_WIDTH: number = 0.08;
    private static readonly _DEFAULT_RING_SOLIDITY: number = 0.8;
    private static readonly _DEFAULT_PARAMS: TentacleFoamParams = {
        collarReach: 6,
        collarRadius: 2.8,
        collarResponse: 5,
        slamAlong: 0.8,
        slamLength: 7,
        slamWidth: 5,
        slamStartRadius: 0.35,
        slamEndRadius: 0.8,
        slamGrowth: 0.8,
        slamDuration: 3.5,
        shockSpeed: 5,
        glow: 0.15,
        flashGlow: 0.3,
    };

    private readonly _foam: FoamThreeShader;
    private readonly _params: TentacleFoamParams = { ...TentacleFoamThreeActor._DEFAULT_PARAMS };
    private readonly _time: UniformNode<'float', number> = uniform(0);
    private readonly _glow: UniformNode<'float', number> = uniform(TentacleFoamThreeActor._DEFAULT_PARAMS.glow);
    private readonly _rippleSpacing: UniformNode<'float', number> = uniform(
        TentacleFoamThreeActor._DEFAULT_RIPPLE_SPACING
    );
    private readonly _rippleSpeed: UniformNode<'float', number> = uniform(TentacleFoamThreeActor._DEFAULT_RIPPLE_SPEED);
    private readonly _rippleSharpness: UniformNode<'float', number> = uniform(
        TentacleFoamThreeActor._DEFAULT_RIPPLE_SHARPNESS
    );
    private readonly _coreRatio: UniformNode<'float', number> = uniform(TentacleFoamThreeActor._DEFAULT_CORE_RATIO);
    private readonly _shockWidth: UniformNode<'float', number> = uniform(TentacleFoamThreeActor._DEFAULT_SHOCK_WIDTH);
    private readonly _ringSolidity: UniformNode<'float', number> = uniform(
        TentacleFoamThreeActor._DEFAULT_RING_SOLIDITY
    );
    private readonly _collarStrengths: number[] = Array.from({ length: TentaclesModel.poolSize }, () => 0);
    private readonly _collarPositions: Vector3[] = Array.from({ length: TentaclesModel.poolSize }, () => new Vector3());
    private readonly _slams: SlamFoam[] = Array.from({ length: TentaclesModel.poolSize }, () => ({
        x: 0,
        z: 0,
        heading: 0,
        age: TentacleFoamThreeActor._UNUSED_AGE,
    }));
    private readonly _data: Vector4[] = Array.from({ length: TentaclesModel.poolSize * 2 }, () => new Vector4());
    private readonly _dataNode: UniformArrayNode<'vec4'>;
    private readonly _matrix = new Matrix4();
    private readonly _xAxis = new Vector3();
    private readonly _zAxis = new Vector3();
    private readonly _point = new Vector3();
    private readonly _geometry: PlaneGeometry;
    private readonly _material: MeshBasicNodeMaterial;
    private readonly _mesh: InstancedMesh;
    private _nextSlam = 0;

    constructor(foam: FoamThreeShader) {
        super();
        this._foam = foam;
        this._dataNode = uniformArray<'vec4'>(this._data, 'vec4');
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private _generateGeometry(): PlaneGeometry {
        const geometry = new PlaneGeometry(2, 2, TentacleFoamThreeActor._SEGMENTS, TentacleFoamThreeActor._SEGMENTS);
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
        material.colorNode = this._foam.getColorNode(this._glow);
        material.opacityNode = this._foam.getOpacityNode(this._generateMaskNode());
        return material;
    }

    private _generateMaskNode(): Node<'float'> {
        const data = varying(this._dataNode.element(instanceIndex));
        const metres = data.x;
        const radius = data.y;
        const distance = uv().mul(2).sub(1).length();
        const patch = float(1).sub(smoothstep(radius.mul(this._coreRatio), radius, distance));
        const emittedAt = this._time.sub(distance.mul(metres).div(this._rippleSpeed));
        const wave = sin(
            emittedAt
                .mul(this._rippleSpeed)
                .div(this._rippleSpacing)
                .mul(Math.PI * 2)
        )
            .mul(0.5)
            .add(0.5);
        const ripples = smoothstep(float(1).sub(this._rippleSharpness), 1, wave).mul(
            float(1).sub(smoothstep(radius, 1, distance))
        );
        const shock = float(1)
            .sub(smoothstep(0, this._shockWidth, abs(distance.sub(data.w))))
            .mul(step(0, data.w));
        return max(patch, max(ripples, shock).mul(this._ringSolidity)).mul(data.z);
    }

    private _generateMesh(): InstancedMesh {
        const mesh = new InstancedMesh(this._geometry, this._material, this._data.length);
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
        TentaclesModel.onSlam.add(this._onSlam);
    }

    private _removeCallbacks(): void {
        TentaclesModel.onSlam.remove(this._onSlam);
    }

    private readonly _onSlam = (tentacle: Readonly<Tentacle>): void => {
        const slam = this._slams[this._nextSlam];
        if (!slam) return;
        this._nextSlam = (this._nextSlam + 1) % this._slams.length;
        TentaclesModel.getPoint(tentacle, this._params.slamAlong, this._point);
        slam.x = this._point.x;
        slam.z = this._point.z;
        slam.heading = tentacle.heading;
        slam.age = 0;
    };

    private _clear(): void {
        this._collarStrengths.fill(0);
        for (const slam of this._slams) slam.age = TentacleFoamThreeActor._UNUSED_AGE;
        this._mesh.count = 0;
    }

    private _updateCollars(dt: number, count: number): number {
        const { collarReach, collarRadius, collarResponse } = this._params;
        const tentacles = TentaclesModel.tentacles;
        let index = count;
        for (let slot = 0; slot < tentacles.length; slot++) {
            const tentacle = tentacles[slot];
            const position = this._collarPositions[slot];
            if (!tentacle || !position) continue;
            const surfaceAlong = tentacle.phase === TentaclePhase.IDLE ? -1 : TentaclesModel.getSurfaceAlong(tentacle);
            const isPiercing = surfaceAlong >= 0;
            if (isPiercing) TentaclesModel.getPoint(tentacle, surfaceAlong, position);
            const strength = MathUtils.damp(this._collarStrengths[slot] ?? 0, isPiercing ? 1 : 0, collarResponse, dt);
            this._collarStrengths[slot] = strength;
            if (strength < TentacleFoamThreeActor._MIN_STRENGTH) continue;
            this._xAxis.set(collarReach, 0, 0);
            this._zAxis.set(0, 0, collarReach);
            const radius = collarRadius / collarReach;
            this._writeInstance(
                index,
                position.x,
                position.z,
                collarReach,
                radius,
                strength,
                TentacleFoamThreeActor._NO_SHOCK
            );
            index++;
        }
        return index;
    }

    private _updateSlams(dt: number, count: number): number {
        const { slamLength, slamWidth, slamStartRadius, slamEndRadius, slamGrowth, slamDuration, shockSpeed } =
            this._params;
        let index = count;
        for (const slam of this._slams) {
            if (slam.age < 0) continue;
            slam.age += dt;
            if (slam.age >= slamDuration) {
                slam.age = TentacleFoamThreeActor._UNUSED_AGE;
                continue;
            }
            const growth = MathUtils.smoothstep(slam.age, 0, slamGrowth);
            const radius = MathUtils.lerp(slamStartRadius, slamEndRadius, growth);
            const strength = 1 - MathUtils.smoothstep(slam.age, slamDuration * 0.4, slamDuration);
            const forwardX = Math.sin(slam.heading);
            const forwardZ = Math.cos(slam.heading);
            this._xAxis.set(forwardZ * slamWidth, 0, -forwardX * slamWidth);
            this._zAxis.set(forwardX * slamLength, 0, forwardZ * slamLength);
            const shock = (slam.age * shockSpeed) / slamWidth;
            this._writeInstance(index, slam.x, slam.z, slamWidth, radius, strength, shock);
            index++;
        }
        return index;
    }

    private _writeInstance(
        index: number,
        x: number,
        z: number,
        metres: number,
        radius: number,
        strength: number,
        shock: number
    ): void {
        this._matrix.makeBasis(this._xAxis, TentacleFoamThreeActor._UP, this._zAxis).setPosition(x, 0, z);
        this._mesh.setMatrixAt(index, this._matrix);
        this._data[index]?.set(metres, radius, strength, shock);
    }

    public override update(dt: number): void {
        super.update(dt);
        this._time.value += dt;
        this._glow.value = this._params.glow + StormModel.flash * this._params.flashGlow;
        const collarCount = this._updateCollars(dt, 0);
        const count = this._updateSlams(dt, collarCount);
        this._mesh.count = count;
        if (count > 0) this._mesh.instanceMatrix.needsUpdate = true;
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        this._mesh.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        super.setupDebug(folder);
        const foamFolder = DebugManager.getSectionFolder(DebugSectionId.KRAKEN, 'Tentacle foam');
        foamFolder.addBinding(this._params, 'glow', { min: 0, max: 1, step: 0.01 });
        foamFolder.addBinding(this._params, 'flashGlow', { min: 0, max: 2, step: 0.01 });
        foamFolder.addBinding(this._params, 'collarReach', { min: 1, max: 15, step: 0.1 });
        foamFolder.addBinding(this._params, 'collarRadius', { min: 0.5, max: 10, step: 0.1 });
        foamFolder.addBinding(this._params, 'slamLength', { min: 1, max: 20, step: 0.1 });
        foamFolder.addBinding(this._params, 'slamWidth', { min: 1, max: 15, step: 0.1 });
        foamFolder.addBinding(this._params, 'slamDuration', { min: 0.5, max: 10, step: 0.1 });
        const detailsFolder = foamFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'collarResponse', { min: 0.5, max: 20, step: 0.1 });
        detailsFolder.addBinding(this._params, 'slamAlong', { min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._params, 'slamStartRadius', { min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._params, 'slamEndRadius', { min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._params, 'slamGrowth', { min: 0.1, max: 5, step: 0.05 });
        detailsFolder.addBinding(this._params, 'shockSpeed', { min: 0, max: 20, step: 0.1 });
        detailsFolder.addBinding(this._rippleSpacing, 'value', {
            label: 'rippleSpacing',
            min: 0.1,
            max: 5,
            step: 0.05,
        });
        detailsFolder.addBinding(this._rippleSpeed, 'value', { label: 'rippleSpeed', min: 0, max: 6, step: 0.05 });
        detailsFolder.addBinding(this._rippleSharpness, 'value', {
            label: 'rippleSharpness',
            min: 0.01,
            max: 1,
            step: 0.01,
        });
        detailsFolder.addBinding(this._coreRatio, 'value', { label: 'coreRatio', min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._shockWidth, 'value', { label: 'shockWidth', min: 0.01, max: 0.5, step: 0.01 });
        detailsFolder.addBinding(this._ringSolidity, 'value', { label: 'ringSolidity', min: 0, max: 4, step: 0.05 });
    }
}

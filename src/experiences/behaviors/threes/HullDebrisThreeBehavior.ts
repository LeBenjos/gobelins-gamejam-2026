import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import type DustThreeMaterial from '@/materials/threes/dusts/DustThreeMaterial';
import BoatModel from '@/models/BoatModel';
import HullModel from '@/models/HullModel';
import { MathUtils, Matrix4, Quaternion, Vector3, type Mesh, type Object3D, type Sprite } from 'three';
import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import type { FolderApi } from 'tweakpane';

interface HullDebrisParams {
    outwardSpeed: number;
    upwardSpeed: number;
    boatVelocityShare: number;
    speedSpread: number;
    spinSpeed: number;
    gravity: number;
    waterDrag: number;
    lifetime: number;
    dustPerPiece: number;
    dustSize: number;
    dustJitter: number;
    dustSpeed: number;
    dustBoatVelocityShare: number;
    breakSpread: number;
}

interface Debris {
    mesh: Mesh;
    restPosition: Vector3;
    restQuaternion: Quaternion;
    position: Vector3;
    quaternion: Quaternion;
    velocity: Vector3;
    spinAxis: Vector3;
    spinSpeed: number;
    age: number;
    isThrown: boolean;
    isFlying: boolean;
}

export default class HullDebrisThreeBehavior extends ThreeBehaviorBase {
    private static readonly _DEFAULT_PARAMS: HullDebrisParams = {
        outwardSpeed: 1.5,
        upwardSpeed: 2.5,
        boatVelocityShare: 1,
        speedSpread: 0.4,
        spinSpeed: 8,
        gravity: 9.8,
        waterDrag: 4,
        lifetime: 3,
        dustPerPiece: 2,
        dustSize: 0.7,
        dustJitter: 0.25,
        dustSpeed: 1.2,
        dustBoatVelocityShare: 0.85,
        breakSpread: 1,
    };
    private static readonly _UP: Vector3 = new Vector3(0, 1, 0);

    private readonly _levels: readonly (readonly Debris[])[];
    private readonly _debris: readonly Debris[];
    private readonly _dust: Sprite;
    private readonly _dustMaterial: DustThreeMaterial;
    private readonly _params: HullDebrisParams = { ...HullDebrisThreeBehavior._DEFAULT_PARAMS };
    private readonly _targetPosition = new Vector3();
    private readonly _targetQuaternion = new Quaternion();
    private readonly _targetScale = new Vector3();
    private readonly _localFromWorld = new Matrix4();
    private readonly _localFromWorldQuaternion = new Quaternion();
    private readonly _spin = new Quaternion();
    private readonly _outward = new Vector3();
    private readonly _breakOrigin = new Vector3();
    private readonly _dustOrigin = new Vector3();
    private readonly _dustVelocity = new Vector3();
    private _wear = 0;
    private _flyingCount = 0;

    constructor(target: Object3D, levels: readonly (readonly Mesh[])[], dust: Sprite, dustMaterial: DustThreeMaterial) {
        super(target);
        this._levels = levels.map((meshes) => meshes.map((mesh) => HullDebrisThreeBehavior._CreateDebris(mesh)));
        this._debris = this._levels.flat();
        this._dust = dust;
        this._dustMaterial = dustMaterial;
    }

    private static _CreateDebris(mesh: Mesh): Debris {
        return {
            mesh,
            restPosition: mesh.position.clone(),
            restQuaternion: mesh.quaternion.clone(),
            position: new Vector3(),
            quaternion: new Quaternion(),
            velocity: new Vector3(),
            spinAxis: new Vector3(),
            spinSpeed: 0,
            age: 0,
            isThrown: false,
            isFlying: false,
        };
    }

    public override init(): void {
        this.reset();
        super.init();
        this._addCallbacks();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
        this._hideAll();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        BoatModel.onSnap.add(this._onBoatSnap);
    }

    private _removeCallbacks(): void {
        BoatModel.onSnap.remove(this._onBoatSnap);
    }

    private readonly _onBoatSnap = (): void => {
        this._launchAtBreak();
    };

    private _hideAll(): void {
        for (const debris of this._debris) {
            debris.mesh.visible = false;
            debris.mesh.position.copy(debris.restPosition);
            debris.mesh.quaternion.copy(debris.restQuaternion);
            debris.isThrown = false;
            debris.isFlying = false;
        }
        this._wear = 0;
        this._flyingCount = 0;
        this._dustMaterial.clear();
        this._dust.count = 0;
    }

    private _updateWear(): void {
        const wear = HullModel.wear * this._levels.length;
        if (wear === this._wear) return;
        if (wear < this._wear) this._hideAll();
        this._wear = wear;
        this._readTarget();
        for (const [index, levelDebris] of this._levels.entries()) {
            this._updateLevel(levelDebris, MathUtils.clamp(wear - index, 0, 1));
        }
    }

    private _updateLevel(levelDebris: readonly Debris[], share: number): void {
        const thrownCount = Math.round(share * levelDebris.length);
        for (const [index, debris] of levelDebris.entries()) {
            if (index >= thrownCount) debris.mesh.visible = share > 0;
            else if (!debris.isThrown) this._launchFromHull(debris);
        }
    }

    private _readTarget(): void {
        this._target.updateWorldMatrix(true, false);
        this._target.matrixWorld.decompose(this._targetPosition, this._targetQuaternion, this._targetScale);
        this._localFromWorld.copy(this._target.matrixWorld).invert();
        this._localFromWorldQuaternion.copy(this._targetQuaternion).invert();
    }

    private _launchFromHull(debris: Debris): void {
        this._outward.set(debris.restPosition.x, 0, debris.restPosition.z).normalize();
        this._launchPiece(debris, debris.restPosition, this._outward);
    }

    private _launchAtBreak(): void {
        this._readTarget();
        for (const debris of this._debris) {
            const { x, y } = debris.restPosition;
            this._breakOrigin.set(x, y, BoatModel.breakOffset);
            this._outward.set(Math.sign(x), 0, MathUtils.randFloatSpread(this._params.breakSpread)).normalize();
            this._launchPiece(debris, this._breakOrigin, this._outward);
        }
    }

    private _launchPiece(debris: Debris, localOrigin: Vector3, outward: Vector3): void {
        debris.position.copy(localOrigin).applyMatrix4(this._target.matrixWorld);
        debris.quaternion.multiplyQuaternions(this._targetQuaternion, debris.restQuaternion);
        debris.velocity
            .copy(outward)
            .multiplyScalar(this._params.outwardSpeed * this._getSpread())
            .addScaledVector(HullDebrisThreeBehavior._UP, this._params.upwardSpeed * this._getSpread())
            .applyQuaternion(this._targetQuaternion);
        debris.velocity.x += BoatModel.velocityX * this._params.boatVelocityShare;
        debris.velocity.z += BoatModel.velocityZ * this._params.boatVelocityShare;
        debris.spinAxis.randomDirection();
        debris.spinSpeed = this._params.spinSpeed * this._getSpread();
        debris.age = 0;
        debris.isThrown = true;
        if (!debris.isFlying) this._flyingCount++;
        debris.isFlying = true;
        debris.mesh.visible = true;
        this._emitDust(debris.position);
    }

    private _emitDust(origin: Vector3): void {
        const { dustPerPiece, dustSize, dustJitter, dustSpeed, dustBoatVelocityShare } = this._params;
        for (let index = 0; index < dustPerPiece; index++) {
            this._dustOrigin.randomDirection().multiplyScalar(dustJitter).add(origin);
            this._dustVelocity.randomDirection().multiplyScalar(dustSpeed * this._getSpread());
            this._dustVelocity.y = Math.abs(this._dustVelocity.y);
            this._dustVelocity.x += BoatModel.velocityX * dustBoatVelocityShare;
            this._dustVelocity.z += BoatModel.velocityZ * dustBoatVelocityShare;
            this._dustMaterial.emit(this._dustOrigin, this._dustVelocity, dustSize * this._getSpread());
        }
        this._dust.count = this._dustMaterial.count;
    }

    private _getSpread(): number {
        return MathUtils.randFloat(1 - this._params.speedSpread, 1 + this._params.speedSpread);
    }

    private _move(debris: Debris, dt: number): void {
        debris.age += dt;
        if (debris.age > this._params.lifetime) {
            debris.isFlying = false;
            debris.mesh.visible = false;
            this._flyingCount--;
            return;
        }
        debris.velocity.y -= this._params.gravity * dt;
        if (debris.position.y < 0) {
            const drag = Math.exp(-this._params.waterDrag * dt);
            debris.velocity.multiplyScalar(drag);
            debris.spinSpeed *= drag;
        }
        debris.position.addScaledVector(debris.velocity, dt);
        this._spin.setFromAxisAngle(debris.spinAxis, debris.spinSpeed * dt);
        debris.quaternion.premultiply(this._spin);
        debris.mesh.position.copy(debris.position).applyMatrix4(this._localFromWorld);
        debris.mesh.quaternion.multiplyQuaternions(this._localFromWorldQuaternion, debris.quaternion);
    }

    private _updateDust(dt: number): void {
        this._dustMaterial.update(dt);
        this._dust.count = this._dustMaterial.isActive ? this._dustMaterial.count : 0;
    }

    public override update(dt: number): void {
        this._updateWear();
        if (this._dust.count > 0) this._updateDust(dt);
        if (this._flyingCount === 0) return;
        this._readTarget();
        for (const debris of this._debris) if (debris.isFlying) this._move(debris, dt);
    }

    public override setupDebug(folder: FolderApi): void {
        const hullDebrisFolder = folder.addFolder({ title: 'Hull Debris Behavior', expanded: false });
        hullDebrisFolder.addBinding(this, 'isEnabled');
        const sectionFolder = DebugManager.getSectionFolder(DebugSectionId.SHIPWRECK, 'Debris and dust');
        this._setupPiecesDebug(sectionFolder);
        this._setupDustDebug(sectionFolder);
    }

    private _setupPiecesDebug(folder: FolderApi): void {
        const piecesFolder = folder.addFolder({ title: 'Hull pieces', expanded: false });
        piecesFolder.addBinding(this._params, 'outwardSpeed', { min: 0, max: 6, step: 0.1 });
        piecesFolder.addBinding(this._params, 'upwardSpeed', { min: 0, max: 8, step: 0.1 });
        piecesFolder.addBinding(this._params, 'spinSpeed', { min: 0, max: 30, step: 0.5 });
        piecesFolder.addBinding(this._params, 'lifetime', { min: 0.5, max: 8, step: 0.1 });
        const detailsFolder = piecesFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'boatVelocityShare', { min: 0, max: 1, step: 0.05 });
        detailsFolder.addBinding(this._params, 'speedSpread', { min: 0, max: 1, step: 0.05 });
        detailsFolder.addBinding(this._params, 'gravity', { min: 0, max: 30, step: 0.1 });
        detailsFolder.addBinding(this._params, 'waterDrag', { min: 0, max: 20, step: 0.5 });
    }

    private _setupDustDebug(folder: FolderApi): void {
        const dustFolder = folder.addFolder({ title: 'Dust from the pieces', expanded: false });
        dustFolder.addBinding(this._params, 'dustPerPiece', { min: 0, max: 4, step: 1 });
        dustFolder.addBinding(this._params, 'dustSize', { min: 0.1, max: 4, step: 0.05 });
        dustFolder.addBinding(this._params, 'dustSpeed', { min: 0, max: 6, step: 0.1 });
        const detailsFolder = dustFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'dustJitter', { min: 0, max: 2, step: 0.05 });
        detailsFolder.addBinding(this._params, 'dustBoatVelocityShare', { min: 0, max: 1, step: 0.05 });
    }
}

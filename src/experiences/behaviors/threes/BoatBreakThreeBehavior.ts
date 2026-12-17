import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import BoatModel from '@/models/BoatModel';
import { MathUtils, type Object3D } from 'three';
import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import type { FolderApi } from 'tweakpane';

export interface BoatHalf {
    pivot: Object3D;
    mesh: Object3D;
}

interface BoatBreakParams {
    bowPitch: number;
    sternPitch: number;
    gap: number;
    crackOpening: number;
    breakEnd: number;
}

export default class BoatBreakThreeBehavior extends ThreeBehaviorBase {
    private static readonly _DEFAULT_PARAMS: BoatBreakParams = {
        bowPitch: 40,
        sternPitch: 25,
        gap: 0.3,
        crackOpening: 0.2,
        breakEnd: 0.6,
    };

    private readonly _bow: BoatHalf;
    private readonly _stern: BoatHalf;
    private readonly _breakZ: number;
    private readonly _params: BoatBreakParams = { ...BoatBreakThreeBehavior._DEFAULT_PARAMS };

    constructor(target: Object3D, bow: BoatHalf, stern: BoatHalf) {
        super(target);
        this._bow = bow;
        this._stern = stern;
        this._breakZ = bow.pivot.position.z;
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._showBroken(false);
        this._open(0);
    }

    private _showBroken(isBroken: boolean): void {
        this._target.visible = !isBroken;
        this._bow.mesh.visible = isBroken;
        this._stern.mesh.visible = isBroken;
    }

    private _open(opening: number): void {
        const { bowPitch, sternPitch, gap } = this._params;
        this._bow.pivot.position.z = this._breakZ + gap * opening;
        this._bow.pivot.rotation.x = -bowPitch * MathUtils.DEG2RAD * opening;
        this._stern.pivot.position.z = this._breakZ - gap * opening;
        this._stern.pivot.rotation.x = sternPitch * MathUtils.DEG2RAD * opening;
    }

    private _getOpening(progress: number): number {
        const { crackOpening, breakEnd } = this._params;
        const snapProgress = BoatModel.snapProgress;
        if (progress < snapProgress) return crackOpening * (progress / snapProgress) ** 2;
        const snap = MathUtils.clamp(MathUtils.inverseLerp(snapProgress, breakEnd, progress), 0, 1);
        return MathUtils.lerp(crackOpening, 1, 1 - (1 - snap) ** 3);
    }

    public override update(dt: number): void {
        super.update(dt);
        const progress = BoatModel.sinkProgress;
        this._showBroken(progress > 0);
        this._open(this._getOpening(progress));
    }

    public override setupDebug(folder: FolderApi): void {
        const breakFolder = folder.addFolder({ title: 'Boat Break Behavior', expanded: false });
        breakFolder.addBinding(this, 'isEnabled');
        this._setupBreakDebug(DebugManager.getSectionFolder(DebugSectionId.SHIPWRECK, 'Boat breaking'));
    }

    private _setupBreakDebug(folder: FolderApi): void {
        const breakFolder = folder.addFolder({ title: 'Breaking in two', expanded: false });
        breakFolder.addBinding(this._params, 'bowPitch', { min: 0, max: 90, step: 1 });
        breakFolder.addBinding(this._params, 'sternPitch', { min: 0, max: 90, step: 1 });
        breakFolder.addBinding(this._params, 'gap', { min: 0, max: 2, step: 0.05 });
        breakFolder.addBinding(this._params, 'crackOpening', { min: 0, max: 1, step: 0.05 });
        const detailsFolder = breakFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'breakEnd', { min: 0.05, max: 1, step: 0.05 });
    }
}

import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import TickerManager from '@/managers/TickerManager';
import BoatModel from '@/models/BoatModel';
import type Waves from '@/tools/Waves';
import { MathUtils, type Object3D } from 'three';
import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import type { FolderApi } from 'tweakpane';

interface BoatFloatParams {
    sampleSpread: number;
    tiltFactor: number;
    accelerationTilt: number;
    riseResponse: number;
    fallResponse: number;
}

export default class BoatFloatThreeBehavior extends ThreeBehaviorBase {
    private static readonly _DEFAULT_PARAMS: BoatFloatParams = {
        sampleSpread: 0.8,
        tiltFactor: 1,
        accelerationTilt: 0.03,
        riseResponse: 20,
        fallResponse: 6,
    };

    private readonly _waves: Waves;
    private readonly _halfLength: number;
    private readonly _halfWidth: number;
    private readonly _params: BoatFloatParams = { ...BoatFloatThreeBehavior._DEFAULT_PARAMS };
    private _isFloating = false;
    private _bowHeight = 0;
    private _sternHeight = 0;
    private _leftHeight = 0;
    private _rightHeight = 0;
    private _accelerationPitch = 0;

    constructor(target: Object3D, waves: Waves, length: number, width: number) {
        super(target);
        this._waves = waves;
        this._halfLength = length / 2;
        this._halfWidth = width / 2;
    }

    public override init(): void {
        this.reset();
        super.init();
    }

    public override reset(): void {
        super.reset();
        this._isFloating = false;
        this._target.position.y = 0;
        this._target.rotation.set(0, 0, 0);
    }

    private _followWater(height: number, waterHeight: number, dt: number): number {
        const response = waterHeight > height ? this._params.riseResponse : this._params.fallResponse;
        return MathUtils.damp(height, waterHeight, response, dt);
    }

    public override update(dt: number): void {
        const time = TickerManager.elapsedTime;
        const halfLength = this._halfLength * this._params.sampleSpread;
        const halfWidth = this._halfWidth * this._params.sampleSpread;
        const forwardX = Math.sin(BoatModel.heading);
        const forwardZ = Math.cos(BoatModel.heading);
        const { x, z } = BoatModel;
        const bow = this._waves.getHeightAt(x + forwardX * halfLength, z + forwardZ * halfLength, time);
        const stern = this._waves.getHeightAt(x - forwardX * halfLength, z - forwardZ * halfLength, time);
        const left = this._waves.getHeightAt(x + forwardZ * halfWidth, z - forwardX * halfWidth, time);
        const right = this._waves.getHeightAt(x - forwardZ * halfWidth, z + forwardX * halfWidth, time);
        const accelerationPitch = BoatModel.acceleration * this._params.accelerationTilt;
        if (!this._isFloating) {
            this._bowHeight = bow;
            this._sternHeight = stern;
            this._leftHeight = left;
            this._rightHeight = right;
            this._accelerationPitch = accelerationPitch;
            this._isFloating = true;
        } else {
            this._bowHeight = this._followWater(this._bowHeight, bow, dt);
            this._sternHeight = this._followWater(this._sternHeight, stern, dt);
            this._leftHeight = this._followWater(this._leftHeight, left, dt);
            this._rightHeight = this._followWater(this._rightHeight, right, dt);
            this._accelerationPitch = MathUtils.damp(
                this._accelerationPitch,
                accelerationPitch,
                this._params.fallResponse,
                dt
            );
        }
        const { tiltFactor } = this._params;
        const height = (this._bowHeight + this._sternHeight + this._leftHeight + this._rightHeight) / 4;
        const lift = this._halfLength * Math.abs(Math.sin(this._accelerationPitch));
        const wavePitch = -Math.atan2(this._bowHeight - this._sternHeight, 2 * halfLength) * tiltFactor;
        const roll = Math.atan2(this._leftHeight - this._rightHeight, 2 * halfWidth) * tiltFactor;
        this._target.position.y = height + lift;
        this._target.rotation.set(wavePitch - this._accelerationPitch, 0, roll);
    }

    public override setupDebug(folder: FolderApi): void {
        const floatFolder = folder.addFolder({ title: 'Boat Float Behavior', expanded: false });
        floatFolder.addBinding(this, 'isEnabled');
        this._setupTiltDebug(DebugManager.getSectionFolder(DebugSectionId.SEA, 'Boat'));
    }

    private _setupTiltDebug(folder: FolderApi): void {
        const tiltFolder = folder.addFolder({ title: 'Tilt on the waves', expanded: false });
        tiltFolder.addBinding(this._params, 'tiltFactor', { min: 0, max: 2, step: 0.05 });
        tiltFolder.addBinding(this._params, 'accelerationTilt', { min: 0, max: 0.2, step: 0.005 });
        tiltFolder.addBinding(this._params, 'riseResponse', { min: 1, max: 40, step: 0.5 });
        tiltFolder.addBinding(this._params, 'fallResponse', { min: 1, max: 40, step: 0.5 });
        const detailsFolder = tiltFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'sampleSpread', { min: 0.1, max: 1.5, step: 0.05 });
    }
}

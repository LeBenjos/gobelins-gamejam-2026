import ThreeBehaviorBase from '@/behaviors/threes/bases/ThreeBehaviorBase';
import TickerManager from '@/managers/TickerManager';
import BoatModel from '@/models/BoatModel';
import type Waves from '@/tools/Waves';
import { MathUtils, type Object3D } from 'three';
import type { FolderApi } from 'tweakpane';

interface BoatFloatParams {
    sampleSpread: number;
    tiltFactor: number;
    heightResponse: number;
    tiltResponse: number;
}

export default class BoatFloatThreeBehavior extends ThreeBehaviorBase {
    private static readonly _DEFAULT_PARAMS: BoatFloatParams = {
        sampleSpread: 0.8,
        tiltFactor: 1,
        heightResponse: 14,
        tiltResponse: 10,
    };

    private readonly _waves: Waves;
    private readonly _halfLength: number;
    private readonly _halfWidth: number;
    private readonly _params: BoatFloatParams = { ...BoatFloatThreeBehavior._DEFAULT_PARAMS };
    private _isFloating = false;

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
        const height = (bow + stern + left + right) / 4;
        const pitch = -Math.atan2(bow - stern, 2 * halfLength) * this._params.tiltFactor;
        const roll = Math.atan2(left - right, 2 * halfWidth) * this._params.tiltFactor;
        if (!this._isFloating) {
            this._target.position.y = height;
            this._target.rotation.set(pitch, 0, roll);
            this._isFloating = true;
            return;
        }
        const { heightResponse, tiltResponse } = this._params;
        this._target.position.y = MathUtils.damp(this._target.position.y, height, heightResponse, dt);
        this._target.rotation.x = MathUtils.damp(this._target.rotation.x, pitch, tiltResponse, dt);
        this._target.rotation.z = MathUtils.damp(this._target.rotation.z, roll, tiltResponse, dt);
    }

    public override setupDebug(folder: FolderApi): void {
        const floatFolder = folder.addFolder({ title: 'Boat Float Behavior', expanded: false });
        floatFolder.addBinding(this, 'isEnabled');
        floatFolder.addBinding(this._params, 'sampleSpread', { min: 0.1, max: 1.5, step: 0.05 });
        floatFolder.addBinding(this._params, 'tiltFactor', { min: 0, max: 2, step: 0.05 });
        floatFolder.addBinding(this._params, 'heightResponse', { min: 1, max: 40, step: 0.5 });
        floatFolder.addBinding(this._params, 'tiltResponse', { min: 1, max: 40, step: 0.5 });
    }
}

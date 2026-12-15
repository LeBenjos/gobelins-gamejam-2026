import { CameraId } from '@/constants/CameraId';
import { GameState } from '@/constants/GameState';
import { ThreeCameraType } from '@/constants/ThreeCameraType';
import BoatModel from '@/models/BoatModel';
import GameModel from '@/models/GameModel';
import HullModel from '@/models/HullModel';
import { MathUtils, Vector3 } from 'three';
import type { FolderApi } from 'tweakpane';
import ThreeCameraControllerBase, { type ThreeCameraOptions } from './bases/ThreeCameraControllerBase';

interface GameCameraParams {
    distance: number;
    height: number;
    lookAhead: number;
    positionResponse: number;
    headingResponse: number;
    shakeFrequency: number;
    hitShakeDuration: number;
    hitShakeAmplitude: number;
    gameOverShakeDuration: number;
    gameOverShakeAmplitude: number;
}

export default class GameThreeCameraController extends ThreeCameraControllerBase {
    private static readonly _CAMERA_OPTIONS: ThreeCameraOptions = {
        type: ThreeCameraType.PERSPECTIVE,
        fov: 35,
        near: 0.1,
        far: 2000,
    };
    private static readonly _DEFAULT_PARAMS: GameCameraParams = {
        distance: 18,
        height: 7,
        lookAhead: 30,
        positionResponse: 6,
        headingResponse: 3,
        shakeFrequency: 22,
        hitShakeDuration: 0.25,
        hitShakeAmplitude: 0.15,
        gameOverShakeDuration: 0.4,
        gameOverShakeAmplitude: 0.35,
    };

    private readonly _params: GameCameraParams = { ...GameThreeCameraController._DEFAULT_PARAMS };
    private readonly _lookAtPosition = new Vector3();
    private _followX = 0;
    private _followZ = 0;
    private _followHeading = 0;
    private _shakeTime = 0;
    private _shakeDuration = 0;
    private _shakeAmplitude = 0;

    constructor() {
        super(CameraId.THREE_GAME, GameThreeCameraController._CAMERA_OPTIONS);
    }

    public override enable(): void {
        super.enable();
        this._addCallbacks();
        this._snapToBoat();
    }

    public override disable(): void {
        super.disable();
        this._removeCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        BoatModel.onReset.add(this._onBoatReset);
        HullModel.onHit.add(this._onHullHit);
        GameModel.onStateChange.add(this._onGameStateChange);
    }

    private _removeCallbacks(): void {
        BoatModel.onReset.remove(this._onBoatReset);
        HullModel.onHit.remove(this._onHullHit);
        GameModel.onStateChange.remove(this._onGameStateChange);
    }

    private readonly _onBoatReset = (): void => {
        this._snapToBoat();
    };

    private readonly _onHullHit = (): void => {
        this._shake(this._params.hitShakeDuration, this._params.hitShakeAmplitude);
    };

    private readonly _onGameStateChange = (state: GameState): void => {
        if (state === GameState.GAME_OVER) {
            this._shake(this._params.gameOverShakeDuration, this._params.gameOverShakeAmplitude);
        }
    };

    private _snapToBoat(): void {
        this._followX = BoatModel.x;
        this._followZ = BoatModel.z;
        this._followHeading = BoatModel.heading;
        this._shakeDuration = 0;
        this._place();
    }

    private _shake(duration: number, amplitude: number): void {
        this._shakeTime = 0;
        this._shakeDuration = duration;
        this._shakeAmplitude = amplitude;
    }

    private _place(): void {
        const forwardX = Math.sin(this._followHeading);
        const forwardZ = Math.cos(this._followHeading);
        this._container.position.set(
            this._followX - forwardX * this._params.distance,
            this._params.height,
            this._followZ - forwardZ * this._params.distance
        );
        this._lookAtPosition.set(
            this._followX + forwardX * this._params.lookAhead,
            0,
            this._followZ + forwardZ * this._params.lookAhead
        );
        this._camera.position.setScalar(0);
        this._camera.lookAt(this._lookAtPosition);
    }

    private _applyShake(dt: number): void {
        if (this._shakeTime >= this._shakeDuration) return;
        const fade = 1 - this._shakeTime / this._shakeDuration;
        const amplitude = this._shakeAmplitude * fade * fade;
        const angle = this._params.shakeFrequency * Math.PI * 2 * this._shakeTime;
        this._camera.position.set(
            amplitude * Math.sin(angle),
            amplitude * 0.6 * Math.sin(angle * 1.7 + 1.3),
            amplitude * 0.4 * Math.sin(angle * 1.3 + 2.1)
        );
        this._shakeTime += dt;
    }

    public override update(dt: number): void {
        super.update(dt);
        const { positionResponse, headingResponse } = this._params;
        this._followX = MathUtils.damp(this._followX, BoatModel.x, positionResponse, dt);
        this._followZ = MathUtils.damp(this._followZ, BoatModel.z, positionResponse, dt);
        this._followHeading = MathUtils.damp(this._followHeading, BoatModel.heading, headingResponse, dt);
        this._place();
        this._applyShake(dt);
    }

    public setupDebug(folder: FolderApi): void {
        const cameraFolder = folder.addFolder({ title: 'Game Camera', expanded: false });
        cameraFolder.addBinding(this._params, 'distance', { min: 3, max: 40, step: 0.5 });
        cameraFolder.addBinding(this._params, 'height', { min: 1, max: 30, step: 0.5 });
        cameraFolder.addBinding(this._params, 'lookAhead', { min: 0, max: 60, step: 0.5 });
        cameraFolder.addBinding(this._params, 'positionResponse', { min: 0.5, max: 30, step: 0.5 });
        cameraFolder.addBinding(this._params, 'headingResponse', { min: 0.5, max: 30, step: 0.5 });
        cameraFolder.addBinding(this._params, 'shakeFrequency', { min: 1, max: 60, step: 1 });
        cameraFolder.addBinding(this._params, 'hitShakeDuration', { min: 0, max: 2, step: 0.05 });
        cameraFolder.addBinding(this._params, 'hitShakeAmplitude', { min: 0, max: 2, step: 0.01 });
        cameraFolder.addBinding(this._params, 'gameOverShakeDuration', { min: 0, max: 2, step: 0.05 });
        cameraFolder.addBinding(this._params, 'gameOverShakeAmplitude', { min: 0, max: 2, step: 0.01 });
    }
}

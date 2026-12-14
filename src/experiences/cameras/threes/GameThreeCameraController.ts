import { CameraId } from '@/constants/CameraId';
import { ThreeCameraType } from '@/constants/ThreeCameraType';
import BoatModel from '@/models/BoatModel';
import { MathUtils, Vector3 } from 'three';
import type { FolderApi } from 'tweakpane';
import ThreeCameraControllerBase, { type ThreeCameraOptions } from './bases/ThreeCameraControllerBase';

interface GameCameraParams {
    distance: number;
    height: number;
    lookAhead: number;
    positionResponse: number;
    headingResponse: number;
}

export default class GameThreeCameraController extends ThreeCameraControllerBase {
    private static readonly _CAMERA_OPTIONS: ThreeCameraOptions = {
        type: ThreeCameraType.PERSPECTIVE,
        fov: 35,
        near: 0.1,
        far: 1500,
    };
    private static readonly _DEFAULT_PARAMS: GameCameraParams = {
        distance: 18,
        height: 7,
        lookAhead: 30,
        positionResponse: 6,
        headingResponse: 3,
    };

    private readonly _params: GameCameraParams = { ...GameThreeCameraController._DEFAULT_PARAMS };
    private readonly _lookAtPosition = new Vector3();
    private _followX = 0;
    private _followZ = 0;
    private _followHeading = 0;

    constructor() {
        super(CameraId.THREE_GAME, GameThreeCameraController._CAMERA_OPTIONS);
    }

    public override enable(): void {
        super.enable();
        this._snapToBoat();
    }

    private _snapToBoat(): void {
        this._followX = BoatModel.x;
        this._followZ = BoatModel.z;
        this._followHeading = BoatModel.heading;
        this._place();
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
        this._camera.lookAt(this._lookAtPosition);
    }

    public override update(dt: number): void {
        super.update(dt);
        const { positionResponse, headingResponse } = this._params;
        this._followX = MathUtils.damp(this._followX, BoatModel.x, positionResponse, dt);
        this._followZ = MathUtils.damp(this._followZ, BoatModel.z, positionResponse, dt);
        this._followHeading = MathUtils.damp(this._followHeading, BoatModel.heading, headingResponse, dt);
        this._place();
    }

    public setupDebug(folder: FolderApi): void {
        const cameraFolder = folder.addFolder({ title: 'Game Camera', expanded: false });
        cameraFolder.addBinding(this._params, 'distance', { min: 3, max: 40, step: 0.5 });
        cameraFolder.addBinding(this._params, 'height', { min: 1, max: 30, step: 0.5 });
        cameraFolder.addBinding(this._params, 'lookAhead', { min: 0, max: 60, step: 0.5 });
        cameraFolder.addBinding(this._params, 'positionResponse', { min: 0.5, max: 30, step: 0.5 });
        cameraFolder.addBinding(this._params, 'headingResponse', { min: 0.5, max: 30, step: 0.5 });
    }
}

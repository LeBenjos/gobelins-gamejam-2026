import { CameraId } from '@/constants/CameraId';
import { DebugSectionId } from '@/constants/DebugSectionId';
import { GameState } from '@/constants/GameState';
import { KrakenPhase } from '@/constants/KrakenPhase';
import { ThreeCameraType } from '@/constants/ThreeCameraType';
import DebugManager from '@/managers/DebugManager';
import BoatModel from '@/models/BoatModel';
import GameModel from '@/models/GameModel';
import HullModel from '@/models/HullModel';
import KrakenModel from '@/models/KrakenModel';
import LighthouseModel from '@/models/LighthouseModel';
import TentaclesModel from '@/models/TentaclesModel';
import TyphoonModel from '@/models/TyphoonModel';
import ViewpointModel from '@/models/ViewpointModel';
import AngleUtils from '@/utils/AngleUtils';
import HarmonicUtils, { type Harmonic } from '@/utils/HarmonicUtils';
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import type { FolderApi } from 'tweakpane';
import ThreeCameraControllerBase, { type ThreeCameraOptions } from './bases/ThreeCameraControllerBase';

interface GameCameraParams {
    distance: number;
    height: number;
    lookAhead: number;
    positionResponse: number;
    headingResponse: number;
    orbitDistance: number;
    orbitHeight: number;
    orbitLookHeight: number;
    whirlpoolOrbitHeight: number;
    whirlpoolLookHeight: number;
    lighthouseFramingAngle: number;
    boatAngle: number;
    boatDistance: number;
    boatHeight: number;
    boatLookHeight: number;
    boatLookShift: number;
    driftAngle: number;
    driftSwing: number;
    driftDistanceSwing: number;
    driftBob: number;
    driftRoll: number;
    lookDelay: number;
    approachDuration: number;
    approachHeight: number;
    approachLookHeight: number;
    approachTurn: number;
    arrivalDuration: number;
    arrivalAngle: number;
    arrivalDistance: number;
    arrivalHeight: number;
    arrivalLanternAngle: number;
    departureDuration: number;
    departureShakeDuration: number;
    departureShakeAmplitude: number;
    wreckAngle: number;
    wreckFocusDuration: number;
    snapShakeDuration: number;
    snapShakeAmplitude: number;
    shakeFrequency: number;
    hitShakeDuration: number;
    hitShakeAmplitude: number;
    gameOverShakeDuration: number;
    gameOverShakeAmplitude: number;
    tentacleLookHeight: number;
    krakenLookResponse: number;
    topHeight: number;
    topBack: number;
    topResponse: number;
    seizeScale: number;
    seizeDuration: number;
}

export default class GameThreeCameraController extends ThreeCameraControllerBase {
    private static readonly _CAMERA_OPTIONS: ThreeCameraOptions = {
        type: ThreeCameraType.PERSPECTIVE,
        fov: 35,
        near: 0.1,
        far: 2000,
    };
    private static readonly _ORBIT_STATES: readonly GameState[] = [
        GameState.MENU,
        GameState.TUTORIAL,
        GameState.INTRO,
        GameState.CALIBRATION,
    ];
    private static readonly _VIEWPOINT_CUT_STATES: readonly GameState[] = [GameState.MENU, GameState.CALIBRATION];
    private static readonly _BOAT_FRAMING_STATES: readonly GameState[] = [GameState.CALIBRATION, GameState.SAILING];
    private static readonly _LIGHTHOUSE_REACHED_STATES: readonly GameState[] = [GameState.OUTRO, GameState.REPAIR];
    private static readonly _DRIFT_ANGLE_HARMONICS: readonly Harmonic[] = [
        { rate: 0.11, phase: 0, weight: 0.7 },
        { rate: 0.27, phase: 1.3, weight: 0.3 },
    ];
    private static readonly _DRIFT_DISTANCE_HARMONICS: readonly Harmonic[] = [
        { rate: 0.17, phase: 2.1, weight: 0.6 },
        { rate: 0.41, phase: 0.4, weight: 0.4 },
    ];
    private static readonly _DRIFT_BOB_HARMONICS: readonly Harmonic[] = [
        { rate: 1.1, phase: 0, weight: 0.6 },
        { rate: 1.9, phase: 2.3, weight: 0.4 },
    ];
    private static readonly _DRIFT_ROLL_HARMONICS: readonly Harmonic[] = [
        { rate: 0.8, phase: 1.2, weight: 0.6 },
        { rate: 1.5, phase: 0.2, weight: 0.4 },
    ];
    private static readonly _DEFAULT_PARAMS: GameCameraParams = {
        distance: 8.5,
        height: 3,
        lookAhead: 5,
        positionResponse: 4,
        headingResponse: 2,
        orbitDistance: 9,
        orbitHeight: 2.5,
        orbitLookHeight: 1,
        whirlpoolOrbitHeight: 4,
        whirlpoolLookHeight: -5,
        lighthouseFramingAngle: 9.5,
        boatAngle: -55,
        boatDistance: 6.5,
        boatHeight: 2,
        boatLookHeight: 0.9,
        boatLookShift: 1.4,
        driftAngle: 165,
        driftSwing: 12,
        driftDistanceSwing: 1.5,
        driftBob: 0.25,
        driftRoll: 2,
        lookDelay: 0.4,
        approachDuration: 2.5,
        approachHeight: 8,
        approachLookHeight: 24,
        approachTurn: 0.5,
        arrivalDuration: 4,
        arrivalAngle: 20,
        arrivalDistance: 55,
        arrivalHeight: 3,
        arrivalLanternAngle: 10,
        departureDuration: 4,
        departureShakeDuration: 0.8,
        departureShakeAmplitude: 0.06,
        wreckAngle: 120,
        wreckFocusDuration: 2,
        snapShakeDuration: 0.6,
        snapShakeAmplitude: 0.25,
        shakeFrequency: 22,
        hitShakeDuration: 0.25,
        hitShakeAmplitude: 0.15,
        gameOverShakeDuration: 0.4,
        gameOverShakeAmplitude: 0.35,
        tentacleLookHeight: 3,
        krakenLookResponse: 1.5,
        topHeight: 38,
        topBack: 2.5,
        topResponse: 1.2,
        seizeScale: 0.5,
        seizeDuration: 3,
    };

    private readonly _params: GameCameraParams = { ...GameThreeCameraController._DEFAULT_PARAMS };
    private readonly _lookAtPosition = new Vector3();
    private readonly _followLookPosition = new Vector3();
    private readonly _topPosition = new Vector3();
    private readonly _topLookPosition = new Vector3();
    private _followX = 0;
    private _followZ = 0;
    private _followHeading = 0;
    private _orbitAngle = 0;
    private _followAngle = 0;
    private _driftTime = 0;
    private _shakeTime = 0;
    private _shakeDuration = 0;
    private _shakeAmplitude = 0;
    private _krakenLook = 0;
    private _topView = 0;

    constructor() {
        super(CameraId.THREE_GAME, GameThreeCameraController._CAMERA_OPTIONS);
    }

    public override enable(): void {
        super.enable();
        this._addCallbacks();
        this._snapToViewpoint();
    }

    public override disable(): void {
        super.disable();
        this._removeCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        BoatModel.onReset.add(this._onBoatReset);
        BoatModel.onSnap.add(this._onBoatSnap);
        HullModel.onHit.add(this._onHullHit);
        GameModel.onStateChange.add(this._onGameStateChange);
    }

    private _removeCallbacks(): void {
        BoatModel.onReset.remove(this._onBoatReset);
        BoatModel.onSnap.remove(this._onBoatSnap);
        HullModel.onHit.remove(this._onHullHit);
        GameModel.onStateChange.remove(this._onGameStateChange);
    }

    private readonly _onBoatReset = (): void => {
        this._snapToViewpoint();
    };

    private readonly _onHullHit = (): void => {
        this._shake(this._params.hitShakeDuration, this._params.hitShakeAmplitude);
    };

    private readonly _onBoatSnap = (): void => {
        this._shake(this._params.snapShakeDuration, this._params.snapShakeAmplitude);
    };

    private readonly _onGameStateChange = (state: GameState): void => {
        if (GameThreeCameraController._VIEWPOINT_CUT_STATES.includes(state)) this._snapToViewpoint();
        if (state === GameState.SAILING) this._startDeparture();
        if (state === GameState.GAME_OVER) this._startWreckFocus();
    };

    private _snapToViewpoint(): void {
        this._followX = ViewpointModel.x;
        this._followZ = ViewpointModel.z;
        this._followHeading = ViewpointModel.heading;
        this._driftTime = 0;
        this._topView = 0;
        this._orbitAngle = this._getDriftAngle();
        this._aimFollowAngle();
        this._shakeDuration = 0;
        this._place(this._getFollowWeight());
    }

    private _startDeparture(): void {
        this._aimFollowAngle();
        this._shake(this._params.departureShakeDuration, this._params.departureShakeAmplitude);
    }

    private _startWreckFocus(): void {
        this._orbitAngle = this._getClearSide() * this._params.wreckAngle * MathUtils.DEG2RAD;
        this._aimFollowAngle();
        this._shake(this._params.gameOverShakeDuration, this._params.gameOverShakeAmplitude);
    }

    private _getClearSide(): number {
        const sideX = Math.cos(this._followHeading);
        const sideZ = -Math.sin(this._followHeading);
        return BoatModel.bounceNormalX * sideX + BoatModel.bounceNormalZ * sideZ < 0 ? -1 : 1;
    }

    private _aimFollowAngle(): void {
        this._followAngle = this._orbitAngle + AngleUtils.Wrap(Math.PI - this._orbitAngle);
    }

    private _getDriftAngle(): number {
        const { boatAngle, driftAngle, driftSwing } = this._params;
        const baseAngle = this._isFramingBoat() ? boatAngle : driftAngle;
        const swing = HarmonicUtils.Sum(this._driftTime, GameThreeCameraController._DRIFT_ANGLE_HARMONICS);
        return (baseAngle + driftSwing * swing) * MathUtils.DEG2RAD;
    }

    private _isFramingBoat(): boolean {
        return GameThreeCameraController._BOAT_FRAMING_STATES.includes(GameModel.state);
    }

    private _updateOrbitAngle(): void {
        if (GameModel.state === GameState.GAME_OVER) return;
        this._orbitAngle = this._getDriftAngle();
    }

    private _getFollowWeight(): number {
        const { state, stateTime } = GameModel;
        if (GameThreeCameraController._ORBIT_STATES.includes(state)) return 0;
        if (state === GameState.SAILING) return MathUtils.smootherstep(stateTime, 0, this._params.departureDuration);
        if (state === GameState.GAME_OVER) {
            return 1 - MathUtils.smootherstep(stateTime, 0, this._params.wreckFocusDuration);
        }
        return 1;
    }

    private _shake(duration: number, amplitude: number): void {
        this._shakeTime = 0;
        this._shakeDuration = duration;
        this._shakeAmplitude = amplitude;
    }

    private _aimOrbitLook(): void {
        if (GameModel.state === GameState.GAME_OVER) {
            this._lookAtPosition.set(this._followX, this._getOrbitLookHeight(), this._followZ);
            return;
        }
        if (this._isFramingBoat()) {
            this._aimBoatLook();
            return;
        }
        const { lookAhead, lighthouseFramingAngle } = this._params;
        const { x, y, z } = this._container.position;
        const towardX = LighthouseModel.x - x;
        const towardZ = LighthouseModel.z - z;
        const range = Math.hypot(towardX, towardZ);
        const elevation =
            Math.atan2(LighthouseModel.lightHeight - y, range) - lighthouseFramingAngle * MathUtils.DEG2RAD;
        const reach = lookAhead / range;
        this._lookAtPosition.set(x + towardX * reach, y + Math.tan(elevation) * lookAhead, z + towardZ * reach);
    }

    private _aimBoatLook(): void {
        const { boatLookHeight, boatLookShift } = this._params;
        const towardX = this._followX - this._container.position.x;
        const towardZ = this._followZ - this._container.position.z;
        const range = Math.hypot(towardX, towardZ);
        const shift = range > 0 ? boatLookShift / range : 0;
        this._lookAtPosition.set(this._followX - towardZ * shift, boatLookHeight, this._followZ + towardX * shift);
    }

    private _getOrbitDistance(): number {
        return this._isFramingBoat() ? this._params.boatDistance : this._params.orbitDistance;
    }

    private _getOrbitHeight(): number {
        if (TyphoonModel.hasSwallowedBoat) return this._params.whirlpoolOrbitHeight;
        return this._isFramingBoat() ? this._params.boatHeight : this._params.orbitHeight;
    }

    private _getOrbitLookHeight(): number {
        return TyphoonModel.hasSwallowedBoat ? this._params.whirlpoolLookHeight : this._params.orbitLookHeight;
    }

    private _place(followWeight: number): void {
        const { distance, height, lookAhead, approachHeight, arrivalAngle, arrivalDistance, arrivalHeight } =
            this._params;
        const { driftDistanceSwing, driftBob, driftRoll, lookDelay } = this._params;
        const time = this._driftTime;
        const swell = GameModel.state === GameState.GAME_OVER ? 0 : 1;
        const drift = swell * (1 - followWeight);
        const lookWeight = MathUtils.smoothstep(followWeight, lookDelay, 1);
        const breathing =
            swell * driftDistanceSwing * HarmonicUtils.Sum(time, GameThreeCameraController._DRIFT_DISTANCE_HARMONICS);
        const bob = driftBob * drift * HarmonicUtils.Sum(time, GameThreeCameraController._DRIFT_BOB_HARMONICS);
        const roll = driftRoll * drift * HarmonicUtils.Sum(time, GameThreeCameraController._DRIFT_ROLL_HARMONICS);
        const approach = this._getApproach();
        const arrival = this._getArrival();
        const followAngle = MathUtils.lerp(this._orbitAngle, this._followAngle, followWeight);
        const angle = this._followHeading + followAngle + arrival * arrivalAngle * MathUtils.DEG2RAD;
        const followDistance = MathUtils.lerp(this._getOrbitDistance() + breathing, distance, followWeight);
        const cameraDistance = MathUtils.lerp(followDistance, arrivalDistance, arrival);
        const followHeight = MathUtils.lerp(this._getOrbitHeight(), height, followWeight);
        const approachedHeight = MathUtils.lerp(followHeight, approachHeight, approach);
        const forwardX = Math.sin(this._followHeading);
        const forwardZ = Math.cos(this._followHeading);
        this._container.position.set(
            this._followX + Math.sin(angle) * cameraDistance,
            MathUtils.lerp(approachedHeight, arrivalHeight, arrival) + bob,
            this._followZ + Math.cos(angle) * cameraDistance
        );
        this._aimOrbitLook();
        this._followLookPosition.set(
            this._followX + forwardX * lookAhead,
            this._krakenLook,
            this._followZ + forwardZ * lookAhead
        );
        this._aimLighthouseApproach(approach, arrival);
        this._lookAtPosition.lerp(this._followLookPosition, lookWeight);
        this._applyTopView();
        this._camera.position.setScalar(0);
        this._camera.lookAt(this._lookAtPosition);
        this._camera.rotateZ(roll * MathUtils.DEG2RAD);
    }

    private _updateKrakenLook(dt: number): void {
        const target = GameModel.state === GameState.SAILING ? this._getKrakenLookHeight() : 0;
        this._krakenLook = MathUtils.damp(this._krakenLook, target, this._params.krakenLookResponse, dt);
    }

    private _getKrakenLookHeight(): number {
        return TentaclesModel.activeCount > 0 ? this._params.tentacleLookHeight : 0;
    }

    private _updateTopView(dt: number): void {
        const target = this._isSeenFromAbove() ? 1 : 0;
        this._topView = MathUtils.damp(this._topView, target, this._params.topResponse, dt);
    }

    private _isSeenFromAbove(): boolean {
        if (GameModel.state === GameState.GAME_OVER) return KrakenModel.hasSeized;
        return GameModel.state === GameState.SAILING && KrakenModel.phase === KrakenPhase.WATCH;
    }

    private _getTopScale(): number {
        if (GameModel.state !== GameState.GAME_OVER) return 1;
        const { seizeScale, seizeDuration } = this._params;
        return MathUtils.lerp(1, seizeScale, MathUtils.smootherstep(GameModel.stateTime, 0, seizeDuration));
    }

    private _applyTopView(): void {
        const weight = MathUtils.smootherstep(this._topView, 0, 1);
        if (weight <= 0) return;
        const { topHeight, topBack } = this._params;
        const scale = this._getTopScale();
        const lead = KrakenModel.eyeAhead * scale;
        const forwardX = Math.sin(this._followHeading);
        const forwardZ = Math.cos(this._followHeading);
        const lookX = this._followX + forwardX * lead;
        const lookZ = this._followZ + forwardZ * lead;
        const back = topBack * scale;
        this._topPosition.set(lookX - forwardX * back, topHeight * scale, lookZ - forwardZ * back);
        this._topLookPosition.set(lookX, 0, lookZ);
        this._container.position.lerp(this._topPosition, weight);
        this._lookAtPosition.lerp(this._topLookPosition, weight);
    }

    private _getArrival(): number {
        if (GameModel.state !== GameState.REPAIR) return 0;
        return MathUtils.smootherstep(GameModel.stateTime, 0, this._params.arrivalDuration);
    }

    private _getApproach(): number {
        if (GameThreeCameraController._LIGHTHOUSE_REACHED_STATES.includes(GameModel.state)) return 1;
        if (GameModel.state !== GameState.ARRIVAL) return 0;
        return MathUtils.smootherstep(GameModel.stateTime, 0, this._params.approachDuration);
    }

    private _aimLighthouseApproach(approach: number, arrival: number): void {
        if (approach <= 0) return;
        const { x, y, z } = this._container.position;
        const aheadX = this._followLookPosition.x - x;
        const aheadZ = this._followLookPosition.z - z;
        const aheadYaw = Math.atan2(aheadX, aheadZ);
        const aheadPitch = Math.atan2(this._followLookPosition.y - y, Math.hypot(aheadX, aheadZ));
        const towardX = LighthouseModel.lightX - x;
        const towardZ = LighthouseModel.lightZ - z;
        const range = Math.hypot(towardX, towardZ);
        const { approachLookHeight, arrivalLanternAngle } = this._params;
        const lanternLift = arrival * arrivalLanternAngle * MathUtils.DEG2RAD;
        const towardPitch = Math.atan2(approachLookHeight - y, range) - lanternLift;
        const turn = MathUtils.smoothstep(approach, 0, this._params.approachTurn);
        const yaw = aheadYaw + AngleUtils.Wrap(Math.atan2(towardX, towardZ) - aheadYaw) * turn;
        const pitch = MathUtils.lerp(aheadPitch, towardPitch, approach);
        const reach = range * Math.cos(pitch);
        this._followLookPosition.set(x + Math.sin(yaw) * reach, y + Math.sin(pitch) * range, z + Math.cos(yaw) * reach);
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
        this._followX = MathUtils.damp(this._followX, ViewpointModel.x, positionResponse, dt);
        this._followZ = MathUtils.damp(this._followZ, ViewpointModel.z, positionResponse, dt);
        this._followHeading = MathUtils.damp(this._followHeading, ViewpointModel.heading, headingResponse, dt);
        const followWeight = this._getFollowWeight();
        this._driftTime += dt;
        this._updateKrakenLook(dt);
        this._updateTopView(dt);
        this._updateOrbitAngle();
        this._place(followWeight);
        this._applyShake(dt);
    }

    private _setupLensDebug(): void {
        const camera = this._camera;
        if (!(camera instanceof PerspectiveCamera)) return;
        const folder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Camera');
        folder
            .addBinding(camera, 'fov', { label: 'fieldOfView', min: 10, max: 90, step: 0.5 })
            .on('change', () => camera.updateProjectionMatrix());
    }

    private _setupSailingDebug(): void {
        const folder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Camera');
        folder.addBinding(this._params, 'distance', { min: 3, max: 40, step: 0.5 });
        folder.addBinding(this._params, 'height', { min: 1, max: 30, step: 0.5 });
        folder.addBinding(this._params, 'lookAhead', { min: 0, max: 60, step: 0.5 });
        const detailsFolder = folder.addFolder({ title: 'Follow response', expanded: false });
        detailsFolder.addBinding(this._params, 'positionResponse', { min: 0.5, max: 30, step: 0.5 });
        detailsFolder.addBinding(this._params, 'headingResponse', { min: 0.5, max: 30, step: 0.5 });
    }

    private _setupMenuDebug(): void {
        const folder = DebugManager.getSectionFolder(DebugSectionId.MENU, 'Camera');
        folder.addBinding(this._params, 'orbitDistance', { min: 3, max: 40, step: 0.5 });
        folder.addBinding(this._params, 'orbitHeight', { min: 0.5, max: 20, step: 0.1 });
        folder.addBinding(this._params, 'orbitLookHeight', { min: 0, max: 5, step: 0.1 });
        folder.addBinding(this._params, 'lighthouseFramingAngle', { min: -15, max: 15, step: 0.5 });
        const driftFolder = folder.addFolder({ title: 'Orbit drift', expanded: false });
        driftFolder.addBinding(this._params, 'driftAngle', { min: -180, max: 180, step: 1 });
        driftFolder.addBinding(this._params, 'driftSwing', { min: 0, max: 180, step: 1 });
        driftFolder.addBinding(this._params, 'driftDistanceSwing', { min: 0, max: 5, step: 0.1 });
        driftFolder.addBinding(this._params, 'driftBob', { min: 0, max: 1, step: 0.01 });
        driftFolder.addBinding(this._params, 'driftRoll', { min: 0, max: 10, step: 0.1 });
    }

    private _setupDepartureDebug(): void {
        const folder = DebugManager.getSectionFolder(DebugSectionId.CALIBRATION, 'Camera');
        folder.addBinding(this._params, 'boatAngle', { min: -180, max: 180, step: 1 });
        folder.addBinding(this._params, 'boatDistance', { min: 2, max: 30, step: 0.5 });
        folder.addBinding(this._params, 'boatHeight', { min: 0.3, max: 10, step: 0.1 });
        folder.addBinding(this._params, 'boatLookHeight', { min: -2, max: 5, step: 0.1 });
        folder.addBinding(this._params, 'boatLookShift', { min: -5, max: 5, step: 0.1 });
        folder.addBinding(this._params, 'departureDuration', { min: 0, max: 10, step: 0.1 });
        folder.addBinding(this._params, 'departureShakeDuration', { min: 0, max: 2, step: 0.05 });
        folder.addBinding(this._params, 'departureShakeAmplitude', { min: 0, max: 1, step: 0.01 });
        const detailsFolder = folder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'lookDelay', { min: 0, max: 0.95, step: 0.05 });
    }

    private _setupArrivalDebug(): void {
        const folder = DebugManager.getSectionFolder(DebugSectionId.ARRIVAL, 'Camera');
        folder.addBinding(this._params, 'approachDuration', { min: 0.1, max: 10, step: 0.1 });
        folder.addBinding(this._params, 'approachHeight', { min: 0.5, max: 40, step: 0.5 });
        folder.addBinding(this._params, 'approachLookHeight', { min: 0, max: 40, step: 0.5 });
        folder.addBinding(this._params, 'approachTurn', { min: 0.01, max: 1, step: 0.01 });
        folder.addBinding(this._params, 'arrivalDuration', { min: 0.1, max: 10, step: 0.1 });
        folder.addBinding(this._params, 'arrivalAngle', { min: -180, max: 180, step: 1 });
        folder.addBinding(this._params, 'arrivalDistance', { min: 3, max: 60, step: 0.5 });
        folder.addBinding(this._params, 'arrivalHeight', { min: 0.5, max: 40, step: 0.5 });
        folder.addBinding(this._params, 'arrivalLanternAngle', { min: -17, max: 17, step: 0.5 });
    }

    private _setupHitDebug(): void {
        const hitFolder = DebugManager.getSectionFolder(DebugSectionId.ROCKS, 'Hit on a rock');
        const folder = hitFolder.addFolder({ title: 'Camera shake', expanded: false });
        folder.addBinding(this._params, 'hitShakeAmplitude', { min: 0, max: 2, step: 0.01 });
        folder.addBinding(this._params, 'hitShakeDuration', { min: 0, max: 2, step: 0.05 });
        folder.addBinding(this._params, 'snapShakeAmplitude', { min: 0, max: 2, step: 0.01 });
        folder.addBinding(this._params, 'snapShakeDuration', { min: 0, max: 2, step: 0.05 });
        const detailsFolder = folder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'shakeFrequency', { min: 1, max: 60, step: 1 });
    }

    private _setupWreckDebug(): void {
        const folder = DebugManager.getSectionFolder(DebugSectionId.SHIPWRECK, 'Camera');
        folder.addBinding(this._params, 'wreckAngle', { min: -180, max: 180, step: 1 });
        folder.addBinding(this._params, 'wreckFocusDuration', { min: 0, max: 5, step: 0.1 });
        folder.addBinding(this._params, 'gameOverShakeAmplitude', { min: 0, max: 2, step: 0.01 });
        folder.addBinding(this._params, 'gameOverShakeDuration', { min: 0, max: 2, step: 0.05 });
        const detailsFolder = folder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'whirlpoolOrbitHeight', { min: 0.5, max: 20, step: 0.1 });
        detailsFolder.addBinding(this._params, 'whirlpoolLookHeight', { min: -15, max: 5, step: 0.1 });
    }

    private _setupKrakenDebug(): void {
        const folder = DebugManager.getSectionFolder(DebugSectionId.KRAKEN, 'Camera');
        folder.addBinding(this._params, 'tentacleLookHeight', { min: 0, max: 15, step: 0.1 });
        folder.addBinding(this._params, 'krakenLookResponse', { min: 0.1, max: 10, step: 0.1 });
        folder.addBinding(this._params, 'topHeight', { min: 5, max: 80, step: 0.5 });
        folder.addBinding(this._params, 'topBack', { min: 0.1, max: 30, step: 0.1 });
        folder.addBinding(this._params, 'topResponse', { min: 0.1, max: 10, step: 0.1 });
        folder.addBinding(this._params, 'seizeScale', { min: 0.1, max: 1, step: 0.01 });
        folder.addBinding(this._params, 'seizeDuration', { min: 0.1, max: 10, step: 0.1 });
    }

    public setupDebug(_folder: FolderApi): void {
        this._setupMenuDebug();
        this._setupDepartureDebug();
        this._setupLensDebug();
        this._setupSailingDebug();
        this._setupHitDebug();
        this._setupWreckDebug();
        this._setupArrivalDebug();
        this._setupKrakenDebug();
    }
}

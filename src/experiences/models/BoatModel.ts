import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

interface BoatParams {
    cruiseSpeed: number;
    maxSpeed: number;
    minSpeed: number;
    acceleration: number;
    brakeDeceleration: number;
    coastDeceleration: number;
    turnRate: number;
    turnSpeedReference: number;
    turnResponse: number;
    driftGrip: number;
    maxHeadingAngle: number;
}

class BoatModel {
    private static readonly _DEFAULT_PARAMS: BoatParams = {
        cruiseSpeed: 5,
        maxSpeed: 9,
        minSpeed: 2.5,
        acceleration: 5,
        brakeDeceleration: 6,
        coastDeceleration: 1.5,
        turnRate: 70,
        turnSpeedReference: 3,
        turnResponse: 4,
        driftGrip: 2.5,
        maxHeadingAngle: 80,
    };

    private readonly _params: BoatParams = { ...BoatModel._DEFAULT_PARAMS };
    private _x = 0;
    private _z = 0;
    private _heading = 0;
    private _speed = 0;
    private _velocityX = 0;
    private _velocityZ = 0;
    private _angularVelocity = 0;

    public reset(): void {
        this._x = 0;
        this._z = 0;
        this._heading = 0;
        this._speed = 0;
        this._velocityX = 0;
        this._velocityZ = 0;
        this._angularVelocity = 0;
    }

    private _updateSpeed(dt: number, throttle: number): void {
        const targetSpeed = this._getTargetSpeed(throttle);
        const change = this._getSpeedRate(throttle, targetSpeed) * dt;
        this._speed += MathUtils.clamp(targetSpeed - this._speed, -change, change);
    }

    private _getTargetSpeed(throttle: number): number {
        if (throttle > 0) return this._params.maxSpeed;
        if (throttle < 0) return this._params.minSpeed;
        return this._params.cruiseSpeed;
    }

    private _getSpeedRate(throttle: number, targetSpeed: number): number {
        if (this._speed <= targetSpeed) return this._params.acceleration;
        if (throttle < 0) return this._params.brakeDeceleration;
        return this._params.coastDeceleration;
    }

    private _updateHeading(dt: number, steer: number): void {
        const steering = MathUtils.clamp(this._speed / this._params.turnSpeedReference, 0, 1);
        const targetAngularVelocity = -steer * this._params.turnRate * MathUtils.DEG2RAD * steering;
        this._angularVelocity = MathUtils.damp(
            this._angularVelocity,
            targetAngularVelocity,
            this._params.turnResponse,
            dt
        );
        this._heading += this._angularVelocity * dt;
        this._clampHeading();
    }

    private _clampHeading(): void {
        const maxHeading = this._params.maxHeadingAngle * MathUtils.DEG2RAD;
        if (Math.abs(this._heading) <= maxHeading) return;
        this._heading = MathUtils.clamp(this._heading, -maxHeading, maxHeading);
        this._angularVelocity = 0;
    }

    private _updateVelocity(dt: number): void {
        const targetVelocityX = Math.sin(this._heading) * this._speed;
        const targetVelocityZ = Math.cos(this._heading) * this._speed;
        this._velocityX = MathUtils.damp(this._velocityX, targetVelocityX, this._params.driftGrip, dt);
        this._velocityZ = MathUtils.damp(this._velocityZ, targetVelocityZ, this._params.driftGrip, dt);
    }

    public update(dt: number, throttle: number, steer: number): void {
        this._updateSpeed(dt, throttle);
        this._updateHeading(dt, steer);
        this._updateVelocity(dt);
        this._x += this._velocityX * dt;
        this._z += this._velocityZ * dt;
    }

    public setupDebug(folder: FolderApi): void {
        const boatFolder = folder.addFolder({ title: 'Boat Model', expanded: false });
        boatFolder.addBinding(this, 'speed', { readonly: true });
        boatFolder.addBinding(this._params, 'cruiseSpeed', { min: 0, max: 20, step: 0.1 });
        boatFolder.addBinding(this._params, 'maxSpeed', { min: 0, max: 30, step: 0.1 });
        boatFolder.addBinding(this._params, 'minSpeed', { min: 0, max: 10, step: 0.1 });
        boatFolder.addBinding(this._params, 'acceleration', { min: 0.1, max: 20, step: 0.1 });
        boatFolder.addBinding(this._params, 'brakeDeceleration', { min: 0.1, max: 20, step: 0.1 });
        boatFolder.addBinding(this._params, 'coastDeceleration', { min: 0.1, max: 20, step: 0.1 });
        boatFolder.addBinding(this._params, 'turnRate', { min: 0, max: 180, step: 1 });
        boatFolder.addBinding(this._params, 'turnSpeedReference', { min: 0.1, max: 10, step: 0.1 });
        boatFolder.addBinding(this._params, 'turnResponse', { min: 0.1, max: 20, step: 0.1 });
        boatFolder.addBinding(this._params, 'driftGrip', { min: 0.1, max: 20, step: 0.1 });
        boatFolder.addBinding(this._params, 'maxHeadingAngle', { min: 0, max: 180, step: 1 });
    }

    public get x(): number {
        return this._x;
    }

    public get z(): number {
        return this._z;
    }

    public get heading(): number {
        return this._heading;
    }

    public get speed(): number {
        return this._speed;
    }

    public get angularVelocity(): number {
        return this._angularVelocity;
    }
}

export default new BoatModel();

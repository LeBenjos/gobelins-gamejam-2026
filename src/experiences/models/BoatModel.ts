import AngleUtils from '@/utils/AngleUtils';
import { Action } from '@benjos/cookware';
import { MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

interface BoatParams {
    cruiseSpeed: number;
    maxSpeed: number;
    minSpeed: number;
    acceleration: number;
    brakeDeceleration: number;
    coastDeceleration: number;
    throttleThreshold: number;
    turnRate: number;
    turnSpeedReference: number;
    turnResponse: number;
    driftGrip: number;
    sinkDrag: number;
    sinkDuration: number;
    snapProgress: number;
    autopilotAngle: number;
    hitboxRadius: number;
    hitboxSpacing: number;
}

class BoatModel {
    private static readonly _HITBOX_CIRCLE_COUNT: number = 3;
    private static readonly _HITBOX_CENTER_INDEX: number = (BoatModel._HITBOX_CIRCLE_COUNT - 1) / 2;
    private static readonly _BREAK_OFFSET: number = -0.3;
    private static readonly _DEFAULT_PARAMS: BoatParams = {
        cruiseSpeed: 3.5,
        maxSpeed: 6.5,
        minSpeed: 1.8,
        acceleration: 2.5,
        brakeDeceleration: 4,
        coastDeceleration: 1.2,
        throttleThreshold: 0.5,
        turnRate: 55,
        turnSpeedReference: 2,
        turnResponse: 3,
        driftGrip: 2.5,
        sinkDrag: 1.5,
        sinkDuration: 5,
        snapProgress: 0.35,
        autopilotAngle: 25,
        hitboxRadius: 0.6,
        hitboxSpacing: 0.9,
    };

    private readonly _params: BoatParams = { ...BoatModel._DEFAULT_PARAMS };
    private readonly _hitboxCircleXs = new Float64Array(BoatModel._HITBOX_CIRCLE_COUNT);
    private readonly _hitboxCircleZs = new Float64Array(BoatModel._HITBOX_CIRCLE_COUNT);
    private _x = 0;
    private _z = 0;
    private _heading = 0;
    private _speed = 0;
    private _acceleration = 0;
    private _velocityX = 0;
    private _velocityZ = 0;
    private _bounceNormalX = 0;
    private _bounceNormalZ = 0;
    private _angularVelocity = 0;
    private _sinkTime = 0;
    private _dockDeceleration = 0;
    public readonly onReset = new Action();
    public readonly onSnap = new Action();

    public reset(x: number, z: number, heading: number): void {
        this._x = x;
        this._z = z;
        this._heading = heading;
        this._speed = 0;
        this._acceleration = 0;
        this._velocityX = 0;
        this._velocityZ = 0;
        this._bounceNormalX = 0;
        this._bounceNormalZ = 0;
        this._angularVelocity = 0;
        this._sinkTime = 0;
        this._dockDeceleration = 0;
        this._updateHitbox();
        this.onReset.execute();
    }

    public bounce(normalX: number, normalZ: number, depth: number, restitution: number): void {
        this._bounceNormalX = normalX;
        this._bounceNormalZ = normalZ;
        this._x += normalX * depth;
        this._z += normalZ * depth;
        const normalVelocity = this._velocityX * normalX + this._velocityZ * normalZ;
        if (normalVelocity < 0) {
            this._velocityX -= (1 + restitution) * normalVelocity * normalX;
            this._velocityZ -= (1 + restitution) * normalVelocity * normalZ;
        }
        this._updateHitbox();
    }

    public clampHeading(centerHeading: number, maxAngle: number): void {
        const relativeHeading = AngleUtils.Wrap(this._heading - centerHeading);
        const clampedHeading = MathUtils.clamp(relativeHeading, -maxAngle, maxAngle);
        if (clampedHeading === relativeHeading) return;
        this._heading += clampedHeading - relativeHeading;
        const isTurningOutward = this._angularVelocity * Math.sign(relativeHeading) > 0;
        if (isTurningOutward) this._angularVelocity = 0;
        this._updateHitbox();
    }

    public slowDown(keptRatio: number): void {
        this._speed *= keptRatio;
        this._velocityX *= keptRatio;
        this._velocityZ *= keptRatio;
    }

    public push(velocityX: number, velocityZ: number, angularVelocity: number): void {
        this._velocityX += velocityX;
        this._velocityZ += velocityZ;
        this._angularVelocity += angularVelocity;
    }

    public drift(velocityX: number, velocityZ: number, angularVelocity: number, dt: number): void {
        this._x += velocityX * dt;
        this._z += velocityZ * dt;
        this._heading += angularVelocity * dt;
        this._updateHitbox();
    }

    private _updateSpeed(dt: number, throttle: number): void {
        const targetSpeed = this._getTargetSpeed(throttle);
        const change = this._getSpeedRate(throttle, targetSpeed) * dt;
        const speedChange = MathUtils.clamp(targetSpeed - this._speed, -change, change);
        this._speed += speedChange;
        this._acceleration = dt > 0 ? speedChange / dt : 0;
    }

    private _getTargetSpeed(throttle: number): number {
        if (throttle > this._params.throttleThreshold) return this._params.maxSpeed;
        if (throttle < -this._params.throttleThreshold) return this._params.minSpeed;
        return this._params.cruiseSpeed;
    }

    private _getSpeedRate(throttle: number, targetSpeed: number): number {
        if (this._speed <= targetSpeed) return this._params.acceleration;
        if (throttle < -this._params.throttleThreshold) return this._params.brakeDeceleration;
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
    }

    private _updateVelocity(dt: number): void {
        const targetVelocityX = Math.sin(this._heading) * this._speed;
        const targetVelocityZ = Math.cos(this._heading) * this._speed;
        this._velocityX = MathUtils.damp(this._velocityX, targetVelocityX, this._params.driftGrip, dt);
        this._velocityZ = MathUtils.damp(this._velocityZ, targetVelocityZ, this._params.driftGrip, dt);
    }

    private _updateHitbox(): void {
        const spacingX = Math.sin(this._heading) * this._params.hitboxSpacing;
        const spacingZ = Math.cos(this._heading) * this._params.hitboxSpacing;
        for (let index = 0; index < BoatModel._HITBOX_CIRCLE_COUNT; index++) {
            const offset = BoatModel._HITBOX_CENTER_INDEX - index;
            this._hitboxCircleXs[index] = this._x + spacingX * offset;
            this._hitboxCircleZs[index] = this._z + spacingZ * offset;
        }
    }

    private _move(dt: number): void {
        this._updateVelocity(dt);
        this._translate(dt);
    }

    private _translate(dt: number): void {
        this._x += this._velocityX * dt;
        this._z += this._velocityZ * dt;
        this._updateHitbox();
    }

    public sailToward(dt: number, targetX: number, targetZ: number): void {
        const bearing = Math.atan2(targetX - this._x, targetZ - this._z);
        const headingError = AngleUtils.Wrap(bearing - this._heading);
        const steer = MathUtils.clamp(-headingError / (this._params.autopilotAngle * MathUtils.DEG2RAD), -1, 1);
        this.update(dt, 0, steer);
    }

    public startDocking(distance: number): void {
        this._dockDeceleration = distance > 0 ? (this._speed * this._speed) / (2 * distance) : Infinity;
    }

    public dock(dt: number): void {
        const speedChange = Math.min(this._speed, this._dockDeceleration * dt);
        this._speed -= speedChange;
        this._acceleration = dt > 0 ? -speedChange / dt : 0;
        this._updateHeading(dt, 0);
        this._move(dt);
    }

    public sink(dt: number): void {
        const { sinkDrag } = this._params;
        const wasSnapped = this._isSnappedAt(this._sinkTime);
        this._sinkTime += dt;
        if (!wasSnapped && this._isSnappedAt(this._sinkTime)) this.onSnap.execute();
        this._speed = MathUtils.damp(this._speed, 0, sinkDrag, dt);
        this._acceleration = 0;
        this._angularVelocity = MathUtils.damp(this._angularVelocity, 0, sinkDrag, dt);
        this._heading += this._angularVelocity * dt;
        this._velocityX = MathUtils.damp(this._velocityX, 0, sinkDrag, dt);
        this._velocityZ = MathUtils.damp(this._velocityZ, 0, sinkDrag, dt);
        this._translate(dt);
    }

    private _isSnappedAt(sinkTime: number): boolean {
        return sinkTime > 0 && sinkTime >= this._params.snapProgress * this._params.sinkDuration;
    }

    public update(dt: number, throttle: number, steer: number): void {
        this._updateSpeed(dt, throttle);
        this._updateHeading(dt, steer);
        this._move(dt);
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
        boatFolder.addBinding(this._params, 'throttleThreshold', { min: 0, max: 0.95, step: 0.05 });
        boatFolder.addBinding(this._params, 'turnRate', { min: 0, max: 180, step: 1 });
        boatFolder.addBinding(this._params, 'turnSpeedReference', { min: 0.1, max: 10, step: 0.1 });
        boatFolder.addBinding(this._params, 'turnResponse', { min: 0.1, max: 20, step: 0.1 });
        boatFolder.addBinding(this._params, 'driftGrip', { min: 0.1, max: 20, step: 0.1 });
        boatFolder.addBinding(this._params, 'sinkDrag', { min: 0.1, max: 10, step: 0.1 });
        boatFolder.addBinding(this._params, 'sinkDuration', { min: 0.5, max: 10, step: 0.1 });
        boatFolder.addBinding(this._params, 'snapProgress', { min: 0, max: 1, step: 0.05 });
        boatFolder.addBinding(this._params, 'autopilotAngle', { min: 1, max: 90, step: 1 });
        boatFolder.addBinding(this._params, 'hitboxRadius', { min: 0.1, max: 2, step: 0.05 });
        boatFolder.addBinding(this._params, 'hitboxSpacing', { min: 0, max: 2, step: 0.05 });
    }

    public getHitboxCircleX(index: number): number {
        const x = this._hitboxCircleXs[index];
        if (x === undefined) throw new Error(`[BoatModel]: no hitbox circle at index ${index}`);
        return x;
    }

    public getHitboxCircleZ(index: number): number {
        const z = this._hitboxCircleZs[index];
        if (z === undefined) throw new Error(`[BoatModel]: no hitbox circle at index ${index}`);
        return z;
    }

    public get hitboxCircleCount(): number {
        return BoatModel._HITBOX_CIRCLE_COUNT;
    }

    public get hitboxRadius(): number {
        return this._params.hitboxRadius;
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

    public get acceleration(): number {
        return this._acceleration;
    }

    public get velocityX(): number {
        return this._velocityX;
    }

    public get velocityZ(): number {
        return this._velocityZ;
    }

    public get bounceNormalX(): number {
        return this._bounceNormalX;
    }

    public get bounceNormalZ(): number {
        return this._bounceNormalZ;
    }

    public get angularVelocity(): number {
        return this._angularVelocity;
    }

    public get sinkProgress(): number {
        return MathUtils.clamp(this._sinkTime / this._params.sinkDuration, 0, 1);
    }

    public get snapProgress(): number {
        return this._params.snapProgress;
    }

    public get breakOffset(): number {
        return BoatModel._BREAK_OFFSET;
    }

    public get maxSpeed(): number {
        return this._params.maxSpeed;
    }

    public get minSpeed(): number {
        return this._params.minSpeed;
    }
}

export default new BoatModel();

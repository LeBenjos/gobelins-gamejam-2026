import LampModel from '@/models/LampModel';
import { Vector2, Vector3 } from 'three';
import { acos, atan, float, renderGroup, smoothstep, step, uniform } from 'three/tsl';
import type { Node, UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface LampBeamParams {
    pivotHeight: number;
    penumbra: number;
}

export default class LampBeamThreeShader {
    private static readonly _MIN_DISTANCE: number = 0.001;
    private static readonly _MIN_REACH_DISTANCE: number = 1;
    private static readonly _MIN_POWER: number = 0.001;
    private static readonly _DEFAULT_PARAMS: LampBeamParams = {
        pivotHeight: 0.65,
        penumbra: 0.4,
    };

    private readonly _params: LampBeamParams = { ...LampBeamThreeShader._DEFAULT_PARAMS };
    private readonly _pivot: UniformNode<'vec3', Vector3> = uniform(new Vector3()).setGroup(renderGroup);
    private readonly _direction: UniformNode<'vec3', Vector3> = uniform(new Vector3(0, 0, 1)).setGroup(renderGroup);
    private readonly _flatDirection: UniformNode<'vec2', Vector2> = uniform(new Vector2(0, 1)).setGroup(renderGroup);
    private readonly _outerCos: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _innerCos: UniformNode<'float', number> = uniform(1).setGroup(renderGroup);
    private readonly _targetDistance: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _reach: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);
    private readonly _power: UniformNode<'float', number> = uniform(0).setGroup(renderGroup);

    public getLightNode(position: Node<'vec3'>): Node<'float'> {
        const toPoint = position.sub(this._pivot);
        const distance = toPoint.length();
        const alignment = toPoint.div(distance.max(LampBeamThreeShader._MIN_DISTANCE)).dot(this._direction);
        const insideCone = smoothstep(this._outerCos, this._innerCos, alignment);
        const insideRange = float(1).sub(smoothstep(this._targetDistance, this._reach, distance));
        return this._power.mul(insideCone).mul(insideRange);
    }

    public getReachNode(center: Node<'vec2'>, radius: Node<'float'>): Node<'float'> {
        const toCenter = center.sub(this._pivot.xz);
        const distance = toCenter.length();
        const angle = acos(
            toCenter.div(distance.max(LampBeamThreeShader._MIN_DISTANCE)).dot(this._flatDirection).clamp(-1, 1)
        );
        const angularRadius = atan(radius.div(distance.max(LampBeamThreeShader._MIN_REACH_DISTANCE)));
        return step(angle, acos(this._outerCos).add(angularRadius))
            .mul(step(distance.sub(radius), this._reach))
            .mul(step(LampBeamThreeShader._MIN_POWER, this._power));
    }

    public update(): void {
        const forwardX = Math.sin(LampModel.angle);
        const forwardZ = Math.cos(LampModel.angle);
        this._pivot.value.set(LampModel.pivotX, this._params.pivotHeight, LampModel.pivotZ);
        this._direction.value
            .set(forwardX * LampModel.distance, -this._params.pivotHeight, forwardZ * LampModel.distance)
            .normalize();
        this._flatDirection.value.set(forwardX, forwardZ);
        this._outerCos.value = Math.cos(LampModel.coneAngle);
        this._innerCos.value = Math.cos(LampModel.coneAngle * (1 - this._params.penumbra));
        this._targetDistance.value = LampModel.distance;
        this._reach.value = LampModel.reach;
        this._power.value = LampModel.power;
    }

    public setupDebug(folder: FolderApi): void {
        const lampBeamFolder = folder.addFolder({ title: 'Lamp Beam', expanded: false });
        lampBeamFolder.addBinding(this._params, 'pivotHeight', { min: 0, max: 5, step: 0.05 });
        lampBeamFolder.addBinding(this._params, 'penumbra', { min: 0, max: 1, step: 0.01 });
    }
}

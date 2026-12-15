import { MathUtils, Vector3, type Object3D } from 'three';
import type { FolderApi } from 'tweakpane';

interface AudioSpatialParams {
    isHrtf: boolean;
    rolloffFactor: number;
    maxDistance: number;
    nearCutoff: number;
    farCutoff: number;
    filterDistance: number;
}

export interface SpatialNodes {
    readonly panner: PannerNode;
    readonly filter: BiquadFilterNode;
}

export default class AudioSpatial {
    private static readonly _DISTANCE_MODEL: DistanceModelType = 'inverse';
    private static readonly _DEFAULT_PARAMS: AudioSpatialParams = {
        isHrtf: false,
        rolloffFactor: 1,
        maxDistance: 1000,
        nearCutoff: 18000,
        farCutoff: 700,
        filterDistance: 150,
    };

    private readonly _params: AudioSpatialParams = { ...AudioSpatial._DEFAULT_PARAMS };
    private readonly _context: AudioContext;
    private readonly _hasListenerParams: boolean;
    private readonly _registeredNodes = new Set<SpatialNodes>();
    private readonly _listenerPosition = new Vector3();
    private readonly _listenerForward = new Vector3(0, 0, -1);
    private readonly _listenerUp = new Vector3(0, 1, 0);
    private readonly _listenerRight = new Vector3(1, 0, 0);
    private _listenerTarget: Object3D | null = null;

    constructor(context: AudioContext) {
        this._context = context;
        this._hasListenerParams = 'positionX' in context.listener;
    }

    public setListener(target: Object3D | null): void {
        this._listenerTarget = target;
    }

    public register(panner: PannerNode, filter: BiquadFilterNode): SpatialNodes {
        const nodes: SpatialNodes = { panner, filter };
        filter.type = 'lowpass';
        this._applyParams(nodes);
        this._registeredNodes.add(nodes);
        return nodes;
    }

    public unregister(nodes: SpatialNodes): void {
        this._registeredNodes.delete(nodes);
    }

    public setPosition(nodes: SpatialNodes, x: number, y: number, z: number): void {
        nodes.panner.positionX.value = x;
        nodes.panner.positionY.value = y;
        nodes.panner.positionZ.value = z;
        const distance = Math.hypot(
            x - this._listenerPosition.x,
            y - this._listenerPosition.y,
            z - this._listenerPosition.z
        );
        nodes.filter.frequency.value = this._getCutoff(distance);
    }

    private _getCutoff(distance: number): number {
        const { nearCutoff, farCutoff, filterDistance } = this._params;
        const ratio = filterDistance > 0 ? MathUtils.clamp(distance / filterDistance, 0, 1) : 1;
        return nearCutoff * Math.pow(farCutoff / nearCutoff, ratio);
    }

    public update(): void {
        if (!this._listenerTarget) return;
        const matrix = this._listenerTarget.matrixWorld;
        this._listenerPosition.setFromMatrixPosition(matrix);
        this._listenerForward.set(0, 0, -1).transformDirection(matrix);
        this._listenerUp.set(0, 1, 0).transformDirection(matrix);
        this._listenerRight.set(1, 0, 0).transformDirection(matrix);
        this._applyListener();
    }

    private _applyListener(): void {
        const listener = this._context.listener;
        const position = this._listenerPosition;
        const forward = this._listenerForward;
        const up = this._listenerUp;
        if (!this._hasListenerParams) {
            listener.setPosition(position.x, position.y, position.z);
            listener.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
            return;
        }
        listener.positionX.value = position.x;
        listener.positionY.value = position.y;
        listener.positionZ.value = position.z;
        listener.forwardX.value = forward.x;
        listener.forwardY.value = forward.y;
        listener.forwardZ.value = forward.z;
        listener.upX.value = up.x;
        listener.upY.value = up.y;
        listener.upZ.value = up.z;
    }

    public getPointAroundListener(out: Vector3, right: number, forward: number): Vector3 {
        return out
            .copy(this._listenerPosition)
            .addScaledVector(this._listenerRight, right)
            .addScaledVector(this._listenerForward, forward);
    }

    private _applyParams(nodes: SpatialNodes): void {
        const panner = nodes.panner;
        panner.panningModel = this._params.isHrtf ? 'HRTF' : 'equalpower';
        panner.distanceModel = AudioSpatial._DISTANCE_MODEL;
        panner.rolloffFactor = this._params.rolloffFactor;
        panner.maxDistance = this._params.maxDistance;
    }

    private readonly _onParamChange = (): void => {
        for (const nodes of this._registeredNodes) this._applyParams(nodes);
    };

    public setupDebug(folder: FolderApi): void {
        const spatialFolder = folder.addFolder({ title: 'Spatial', expanded: true });
        spatialFolder.addBinding(this._params, 'isHrtf').on('change', this._onParamChange);
        spatialFolder
            .addBinding(this._params, 'rolloffFactor', { min: 0, max: 5, step: 0.05 })
            .on('change', this._onParamChange);
        spatialFolder
            .addBinding(this._params, 'maxDistance', { min: 10, max: 2000, step: 10 })
            .on('change', this._onParamChange);
        spatialFolder.addBinding(this._params, 'nearCutoff', { min: 1000, max: 20000, step: 100 });
        spatialFolder.addBinding(this._params, 'farCutoff', { min: 100, max: 5000, step: 50 });
        spatialFolder.addBinding(this._params, 'filterDistance', { min: 0, max: 500, step: 5 });
    }
}

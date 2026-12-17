import { DataTexture, NearestFilter, RedFormat, UnsignedByteType } from 'three';
import { uniform } from 'three/tsl';
import { MeshToonNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

export interface ToonThreeMaterialParameters {
    color: number;
    shadowShade: number;
    midShade: number;
    midThreshold: number;
    litThreshold: number;
    lightBands: number;
}

export default class ToonThreeMaterial extends MeshToonNodeMaterial {
    private static readonly _RAMP_SIZE: number = 64;
    private static readonly _BYTE_MAX: number = 255;
    private static readonly _FULL_SHADE: number = 1;

    private readonly _params: ToonThreeMaterialParameters;
    private readonly _ramp: DataTexture;
    private readonly _lightBands: UniformNode<'float', number>;

    constructor(parameters: ToonThreeMaterialParameters) {
        super({ color: parameters.color });
        this._params = { ...parameters };
        this._ramp = this._generateRamp();
        this._lightBands = uniform(parameters.lightBands);
        this.gradientMap = this._ramp;
        this.addEventListener('dispose', this._onDispose);
    }

    private _generateRamp(): DataTexture {
        const size = ToonThreeMaterial._RAMP_SIZE;
        const ramp = new DataTexture(new Uint8Array(size), size, 1, RedFormat, UnsignedByteType);
        ramp.magFilter = NearestFilter;
        ramp.minFilter = NearestFilter;
        this._fillRamp(ramp);
        return ramp;
    }

    private _fillRamp(ramp: DataTexture): void {
        const size = ToonThreeMaterial._RAMP_SIZE;
        const data = ramp.image.data as Uint8Array;
        for (let i = 0; i < size; i++) {
            const facing = ((i + 0.5) / size) * 2 - 1;
            data[i] = Math.round(this._getShade(facing) * ToonThreeMaterial._BYTE_MAX);
        }
        ramp.needsUpdate = true;
    }

    private _getShade(facing: number): number {
        const { shadowShade, midShade, midThreshold, litThreshold } = this._params;
        if (facing >= litThreshold) return ToonThreeMaterial._FULL_SHADE;
        if (facing >= midThreshold) return midShade;
        return shadowShade;
    }

    private readonly _onDispose = (): void => {
        this._ramp.dispose();
    };

    public getBandedLightNode(light: Node<'vec3'>): Node<'vec3'> {
        return light.mul(this._lightBands).round().div(this._lightBands);
    }

    public setupDebug(folder: FolderApi, title: string): void {
        const materialFolder = folder.addFolder({ title, expanded: false });
        materialFolder.addBinding(this, 'color', { color: { type: 'float' } });
        const detailsFolder = materialFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._params, 'shadowShade', { min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._params, 'midShade', { min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._params, 'midThreshold', { min: -1, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._params, 'litThreshold', { min: -1, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._lightBands, 'value', { label: 'lightBands', min: 1, max: 8, step: 1 });
        materialFolder.on('change', () => this._fillRamp(this._ramp));
    }
}

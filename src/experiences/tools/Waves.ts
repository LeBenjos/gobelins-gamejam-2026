import { MathUtils, Vector4 } from 'three';
import { cos, dot, float, sin, uniform, vec2 } from 'three/tsl';
import type { Node, UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface WaveParams {
    direction: number;
    amplitude: number;
    wavelength: number;
    speed: number;
}

interface WaveUniforms {
    shape: UniformNode<'vec4', Vector4>;
    omega: UniformNode<'float', number>;
}

export default class Waves {
    private static readonly _DEFAULT_WAVES: readonly WaveParams[] = [
        { direction: 20, amplitude: 0.25, wavelength: 18, speed: 4 },
        { direction: -35, amplitude: 0.14, wavelength: 9, speed: 3 },
        { direction: 80, amplitude: 0.06, wavelength: 4.5, speed: 2 },
    ];

    private readonly _waves: WaveParams[] = Waves._DEFAULT_WAVES.map((wave) => ({ ...wave }));
    private readonly _waveUniforms: WaveUniforms[] = Waves._DEFAULT_WAVES.map(() => ({
        shape: uniform(new Vector4()),
        omega: uniform(0),
    }));
    private readonly _time = uniform(0);
    private readonly _swell = uniform(1);

    constructor() {
        this._applyParams();
    }

    private _applyParams(): void {
        this._waves.forEach((wave, index) => {
            const angle = wave.direction * MathUtils.DEG2RAD;
            const wavenumber = (Math.PI * 2) / wave.wavelength;
            const waveUniforms = this._getWaveUniforms(index);
            waveUniforms.shape.value.set(Math.sin(angle), Math.cos(angle), wave.amplitude, wavenumber);
            waveUniforms.omega.value = wavenumber * wave.speed;
        });
    }

    private _getWaveUniforms(index: number): WaveUniforms {
        const waveUniforms = this._waveUniforms[index];
        if (!waveUniforms) throw new Error(`[Waves]: no wave at index ${index}`);
        return waveUniforms;
    }

    private _getPhaseNode(waveUniforms: WaveUniforms, positionXZ: Node<'vec2'>): Node<'float'> {
        return waveUniforms.shape.w.mul(dot(waveUniforms.shape.xy, positionXZ)).sub(waveUniforms.omega.mul(this._time));
    }

    public getHeightNode(positionXZ: Node<'vec2'>): Node<'float'> {
        let height: Node<'float'> = float(0);
        for (const waveUniforms of this._waveUniforms) {
            height = height.add(waveUniforms.shape.z.mul(sin(this._getPhaseNode(waveUniforms, positionXZ))));
        }
        return height.mul(this._swell);
    }

    public getSlopeNode(positionXZ: Node<'vec2'>): Node<'vec2'> {
        let slope: Node<'vec2'> = vec2(0);
        for (const waveUniforms of this._waveUniforms) {
            const strength = waveUniforms.shape.z.mul(waveUniforms.shape.w);
            slope = slope.add(
                waveUniforms.shape.xy.mul(strength.mul(cos(this._getPhaseNode(waveUniforms, positionXZ))))
            );
        }
        return slope.mul(this._swell);
    }

    public getHeightAt(x: number, z: number, time: number): number {
        let height = 0;
        for (const { shape, omega } of this._waveUniforms) {
            const phase = shape.value.w * (shape.value.x * x + shape.value.y * z) - omega.value * time;
            height += shape.value.z * Math.sin(phase);
        }
        return height * this._swell.value;
    }

    public update(time: number, swell: number): void {
        this._time.value = time;
        this._swell.value = swell;
    }

    public setupDebug(folder: FolderApi): void {
        const wavesFolder = folder.addFolder({ title: 'Waves', expanded: false });
        this._waves.forEach((wave, index) => {
            const waveFolder = wavesFolder.addFolder({ title: `Wave ${index + 1}`, expanded: false });
            waveFolder.addBinding(wave, 'direction', { min: -180, max: 180, step: 1 });
            waveFolder.addBinding(wave, 'amplitude', { min: 0, max: 1.5, step: 0.01 });
            waveFolder.addBinding(wave, 'wavelength', { min: 1, max: 60, step: 0.5 });
            waveFolder.addBinding(wave, 'speed', { min: 0, max: 15, step: 0.1 });
        });
        wavesFolder.on('change', () => this._applyParams());
    }

    public get timeNode(): UniformNode<'float', number> {
        return this._time;
    }
}

import { MathUtils, Uniform, Vector4 } from 'three';
import type { FolderApi } from 'tweakpane';

interface WaveParams {
    direction: number;
    amplitude: number;
    wavelength: number;
    speed: number;
}

export interface WavesUniforms {
    uWaveTime: Uniform<number>;
    uWaves: Uniform<Vector4[]>;
    uWaveOmegas: Uniform<number[]>;
}

export default class Waves {
    private static readonly _DEFAULT_WAVES: readonly WaveParams[] = [
        { direction: 20, amplitude: 0.25, wavelength: 18, speed: 4 },
        { direction: -35, amplitude: 0.14, wavelength: 9, speed: 3 },
        { direction: 80, amplitude: 0.06, wavelength: 4.5, speed: 2 },
    ];

    private readonly _waves: WaveParams[] = Waves._DEFAULT_WAVES.map((wave) => ({ ...wave }));
    private readonly _directionXs = new Float32Array(Waves._DEFAULT_WAVES.length);
    private readonly _directionZs = new Float32Array(Waves._DEFAULT_WAVES.length);
    private readonly _amplitudes = new Float32Array(Waves._DEFAULT_WAVES.length);
    private readonly _wavenumbers = new Float32Array(Waves._DEFAULT_WAVES.length);
    private readonly _omegas = new Float32Array(Waves._DEFAULT_WAVES.length);
    public readonly uniforms: WavesUniforms = {
        uWaveTime: new Uniform(0),
        uWaves: new Uniform(Waves._DEFAULT_WAVES.map(() => new Vector4())),
        uWaveOmegas: new Uniform(Waves._DEFAULT_WAVES.map(() => 0)),
    };

    constructor() {
        this._applyParams();
    }

    private static _Read(values: Float32Array, index: number): number {
        const value = values[index];
        if (value === undefined) throw new Error(`[Waves]: no wave at index ${index}`);
        return value;
    }

    private _applyParams(): void {
        this._waves.forEach((wave, index) => {
            const angle = wave.direction * MathUtils.DEG2RAD;
            const wavenumber = (Math.PI * 2) / wave.wavelength;
            const omega = wavenumber * wave.speed;
            this._directionXs[index] = Math.sin(angle);
            this._directionZs[index] = Math.cos(angle);
            this._amplitudes[index] = wave.amplitude;
            this._wavenumbers[index] = wavenumber;
            this._omegas[index] = omega;
            this.uniforms.uWaves.value[index]?.set(Math.sin(angle), Math.cos(angle), wave.amplitude, wavenumber);
            this.uniforms.uWaveOmegas.value[index] = omega;
        });
    }

    public getHeightAt(x: number, z: number, time: number): number {
        let height = 0;
        for (let index = 0; index < this._waves.length; index++) {
            const phase =
                Waves._Read(this._wavenumbers, index) *
                    (Waves._Read(this._directionXs, index) * x + Waves._Read(this._directionZs, index) * z) -
                Waves._Read(this._omegas, index) * time;
            height += Waves._Read(this._amplitudes, index) * Math.sin(phase);
        }
        return height;
    }

    public update(time: number): void {
        this.uniforms.uWaveTime.value = time;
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

    public get count(): number {
        return this._waves.length;
    }
}

import Rng from '@/tools/Rng';
import {
    DataTexture,
    LinearFilter,
    LinearMipmapLinearFilter,
    NoColorSpace,
    RGBAFormat,
    RepeatWrapping,
    UnsignedByteType,
} from 'three';

interface OceanBandConfig {
    worldSize: number;
    minWavenumber: number;
    maxWavenumber: number;
    waveCount: number;
    spreadPower: number;
    slopeRms: number;
    rotation: number;
    seed: number;
}

export interface OceanBand {
    texture: DataTexture;
    worldSize: number;
    angularFrequency: number;
    slopeScale: number;
    rotation: number;
}

interface SpectrumWave {
    nx: number;
    nz: number;
    amplitude: number;
    phase: number;
}

export default class OceanSpectrumUtils {
    private static readonly _GRAVITY: number = 9.81;
    private static readonly _BACK_WEIGHT: number = 0.08;
    private static readonly _MAX_TRIALS: number = 8000;
    private static readonly _CHANNEL_MAX: number = 255;
    private static readonly _CHANNELS: number = 4;
    private static readonly _MIN_UNIFORM: number = 1e-6;
    private static readonly _AMPLITUDE_FLOOR: number = 0.3;
    private static readonly _BANDS: readonly OceanBandConfig[] = [
        {
            worldSize: 9.3,
            minWavenumber: 5,
            maxWavenumber: 9,
            waveCount: 28,
            spreadPower: 4,
            slopeRms: 0.12,
            rotation: 0,
            seed: 11,
        },
        {
            worldSize: 3.1,
            minWavenumber: 5,
            maxWavenumber: 9,
            waveCount: 28,
            spreadPower: 3,
            slopeRms: 0.1,
            rotation: 0.35,
            seed: 23,
        },
        {
            worldSize: 1.07,
            minWavenumber: 5,
            maxWavenumber: 9,
            waveCount: 24,
            spreadPower: 2,
            slopeRms: 0.08,
            rotation: -0.3,
            seed: 37,
        },
    ];

    public static CreateBands(size: number): OceanBand[] {
        return OceanSpectrumUtils._BANDS.map((config) => {
            const meanWavenumber = (Math.PI * (config.minWavenumber + config.maxWavenumber)) / config.worldSize;
            const { texture, slopeScale } = OceanSpectrumUtils._CreateBand(size, config);
            return {
                texture,
                worldSize: config.worldSize,
                angularFrequency: Math.sqrt(OceanSpectrumUtils._GRAVITY * meanWavenumber),
                slopeScale,
                rotation: config.rotation,
            };
        });
    }

    private static _Gaussian(rng: Rng): number {
        return (
            Math.sqrt(-2 * Math.log(Math.max(rng.next(), OceanSpectrumUtils._MIN_UNIFORM))) *
            Math.cos(2 * Math.PI * rng.next())
        );
    }

    private static _GenerateWaves(config: OceanBandConfig): SpectrumWave[] {
        const rng = new Rng(config.seed);
        const waves: SpectrumWave[] = [];
        const taken = new Set<string>();
        for (let trial = 0; trial < OceanSpectrumUtils._MAX_TRIALS && waves.length < config.waveCount; trial++) {
            const radius = config.minWavenumber + rng.next() * (config.maxWavenumber - config.minWavenumber);
            const angle = rng.next() * Math.PI * 2;
            const nx = Math.round(Math.sin(angle) * radius);
            const nz = Math.round(Math.cos(angle) * radius);
            const length = Math.hypot(nx, nz);
            const key = `${nx},${nz}`;
            if (length < config.minWavenumber || length > config.maxWavenumber || taken.has(key)) continue;
            const alignment = nz / length;
            const weight =
                alignment > 0
                    ? Math.pow(alignment, config.spreadPower)
                    : OceanSpectrumUtils._BACK_WEIGHT * Math.pow(-alignment, config.spreadPower);
            if (rng.next() > weight) continue;
            taken.add(key);
            waves.push({
                nx,
                nz,
                amplitude:
                    (Math.abs(OceanSpectrumUtils._Gaussian(rng)) + OceanSpectrumUtils._AMPLITUDE_FLOOR) /
                    (length * length),
                phase: rng.next() * Math.PI * 2,
            });
        }
        return waves;
    }

    private static _CreateBand(size: number, config: OceanBandConfig): { texture: DataTexture; slopeScale: number } {
        const waves = OceanSpectrumUtils._GenerateWaves(config);
        const sine = Float32Array.from({ length: size }, (_, index) => Math.sin((index / size) * Math.PI * 2));
        const cosine = Float32Array.from({ length: size }, (_, index) => Math.cos((index / size) * Math.PI * 2));
        const count = size * size;
        const rest = new Float32Array(count * 2);
        const quarter = new Float32Array(count * 2);
        const unit = (2 * Math.PI) / config.worldSize;
        for (const wave of waves) {
            const phaseSine = Math.sin(wave.phase);
            const phaseCosine = Math.cos(wave.phase);
            const slopeX = wave.amplitude * wave.nx * unit;
            const slopeZ = wave.amplitude * wave.nz * unit;
            for (let py = 0; py < size; py++) {
                for (let px = 0; px < size; px++) {
                    const index = (((wave.nx * px + wave.nz * py) % size) + size) % size;
                    const sin = sine[index] ?? 0;
                    const cos = cosine[index] ?? 0;
                    const waveSine = sin * phaseCosine + cos * phaseSine;
                    const waveCosine = cos * phaseCosine - sin * phaseSine;
                    const pixel = (py * size + px) * 2;
                    rest[pixel] = (rest[pixel] ?? 0) - slopeX * waveSine;
                    rest[pixel + 1] = (rest[pixel + 1] ?? 0) - slopeZ * waveSine;
                    quarter[pixel] = (quarter[pixel] ?? 0) + slopeX * waveCosine;
                    quarter[pixel + 1] = (quarter[pixel + 1] ?? 0) + slopeZ * waveCosine;
                }
            }
        }
        let squaredSum = 0;
        let peak = 0;
        for (let index = 0; index < count * 2; index++) {
            const restValue = rest[index] ?? 0;
            const quarterValue = quarter[index] ?? 0;
            squaredSum += restValue * restValue;
            peak = Math.max(peak, Math.abs(restValue), Math.abs(quarterValue));
        }
        const normalize = config.slopeRms / Math.sqrt(squaredSum / count / 2);
        const data = new Uint8Array(count * OceanSpectrumUtils._CHANNELS);
        for (let pixel = 0; pixel < count; pixel++) {
            const offset = pixel * OceanSpectrumUtils._CHANNELS;
            data[offset] = OceanSpectrumUtils._Encode(rest[pixel * 2] ?? 0, peak);
            data[offset + 1] = OceanSpectrumUtils._Encode(rest[pixel * 2 + 1] ?? 0, peak);
            data[offset + 2] = OceanSpectrumUtils._Encode(quarter[pixel * 2] ?? 0, peak);
            data[offset + 3] = OceanSpectrumUtils._Encode(quarter[pixel * 2 + 1] ?? 0, peak);
        }
        const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
        texture.colorSpace = NoColorSpace;
        texture.wrapS = RepeatWrapping;
        texture.wrapT = RepeatWrapping;
        texture.magFilter = LinearFilter;
        texture.minFilter = LinearMipmapLinearFilter;
        texture.generateMipmaps = true;
        texture.needsUpdate = true;
        return { texture, slopeScale: peak * normalize };
    }

    private static _Encode(value: number, peak: number): number {
        return Math.round(((value / peak) * 0.5 + 0.5) * OceanSpectrumUtils._CHANNEL_MAX);
    }
}

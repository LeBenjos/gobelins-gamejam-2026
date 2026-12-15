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

export interface OceanBandConfig {
    worldSize: number;
    minWavenumber: number;
    maxWavenumber: number;
    waveCount: number;
    spreadPower: number;
    sharpness: number;
    slopeRms: number;
    seed: number;
}

export interface OceanBand {
    texture: DataTexture;
    worldSize: number;
    speed: number;
}

interface SpectrumWave {
    nx: number;
    nz: number;
    amplitude: number;
    phase: number;
}

export default class OceanSpectrumUtils {
    private static readonly _GRAVITY: number = 9.81;
    private static readonly _BACK_WEIGHT: number = 0.06;
    private static readonly _MAX_TRIALS: number = 5000;
    private static readonly _ANISOTROPY: number = 1;
    private static readonly _CHANNEL_MAX: number = 255;
    private static readonly _MIN_UNIFORM: number = 1e-6;
    private static readonly _AMPLITUDE_FLOOR: number = 0.3;
    private static readonly _CREST_START: number = 0.4;
    private static readonly _CREST_RANGE: number = 2.2;
    private static readonly _BANDS: readonly OceanBandConfig[] = [
        {
            worldSize: 20,
            minWavenumber: 6,
            maxWavenumber: 12,
            waveCount: 18,
            spreadPower: 8,
            sharpness: 1.1,
            slopeRms: 0.16,
            seed: 11,
        },
        {
            worldSize: 7,
            minWavenumber: 6,
            maxWavenumber: 12,
            waveCount: 16,
            spreadPower: 6,
            sharpness: 1,
            slopeRms: 0.2,
            seed: 23,
        },
        {
            worldSize: 2.4,
            minWavenumber: 6,
            maxWavenumber: 12,
            waveCount: 14,
            spreadPower: 3,
            sharpness: 0.8,
            slopeRms: 0.22,
            seed: 37,
        },
    ];

    public static CreateBands(size: number, windAngle: number): OceanBand[] {
        return OceanSpectrumUtils._BANDS.map((config) => {
            const meanWavenumber = (Math.PI * (config.minWavenumber + config.maxWavenumber)) / config.worldSize;
            return {
                texture: OceanSpectrumUtils._CreateBand(size, config, windAngle),
                worldSize: config.worldSize,
                speed: Math.sqrt(OceanSpectrumUtils._GRAVITY / meanWavenumber),
            };
        });
    }

    private static _Gaussian(rng: Rng): number {
        return (
            Math.sqrt(-2 * Math.log(Math.max(rng.next(), OceanSpectrumUtils._MIN_UNIFORM))) *
            Math.cos(2 * Math.PI * rng.next())
        );
    }

    private static _GenerateWaves(config: OceanBandConfig, windAngle: number): SpectrumWave[] {
        const rng = new Rng(config.seed);
        const waves: SpectrumWave[] = [];
        const taken = new Set<string>();
        const windX = Math.sin(windAngle);
        const windZ = Math.cos(windAngle);
        for (let trial = 0; trial < OceanSpectrumUtils._MAX_TRIALS && waves.length < config.waveCount; trial++) {
            const radius = config.minWavenumber + rng.next() * (config.maxWavenumber - config.minWavenumber);
            const angle = rng.next() * Math.PI * 2;
            const nx = Math.round(Math.cos(angle) * radius);
            const nz = Math.round(Math.sin(angle) * radius);
            const length = Math.hypot(nx, nz);
            const key = `${nx},${nz}`;
            if (length < config.minWavenumber || length > config.maxWavenumber || taken.has(key)) continue;
            const alignment = (nx * windX + nz * windZ) / length;
            const weight =
                alignment > 0
                    ? Math.pow(alignment, config.spreadPower)
                    : OceanSpectrumUtils._BACK_WEIGHT * Math.pow(-alignment, config.spreadPower);
            if (rng.next() > weight) continue;
            taken.add(key);
            const wavenumber = (2 * Math.PI * length) / config.worldSize;
            waves.push({
                nx,
                nz,
                amplitude:
                    (Math.abs(OceanSpectrumUtils._Gaussian(rng)) + OceanSpectrumUtils._AMPLITUDE_FLOOR) /
                    (wavenumber * wavenumber),
                phase: rng.next() * Math.PI * 2,
            });
        }
        return waves;
    }

    private static _CreateBand(size: number, config: OceanBandConfig, windAngle: number): DataTexture {
        const waves = OceanSpectrumUtils._GenerateWaves(config, windAngle);
        const sine = new Float32Array(size);
        const cosine = new Float32Array(size);
        for (let index = 0; index < size; index++) {
            sine[index] = Math.sin((index / size) * Math.PI * 2);
            cosine[index] = Math.cos((index / size) * Math.PI * 2);
        }
        const count = size * size;
        const height = new Float32Array(count);
        const gradientX = new Float32Array(count);
        const gradientZ = new Float32Array(count);
        const unit = (2 * Math.PI) / config.worldSize;
        waves.forEach((wave) => {
            const phaseSine = Math.sin(wave.phase);
            const phaseCosine = Math.cos(wave.phase);
            const slopeX = wave.amplitude * wave.nx * unit;
            const slopeZ = wave.amplitude * wave.nz * unit;
            for (let py = 0; py < size; py++) {
                for (let px = 0; px < size; px++) {
                    const index = (((wave.nx * px + wave.nz * py) % size) + size) % size;
                    const sin = sine[index] ?? 0;
                    const cos = cosine[index] ?? 0;
                    const value = sin * phaseCosine + cos * phaseSine;
                    const derivative = cos * phaseCosine - sin * phaseSine;
                    const pixel = py * size + px;
                    height[pixel] = (height[pixel] ?? 0) + wave.amplitude * value;
                    gradientX[pixel] = (gradientX[pixel] ?? 0) + slopeX * derivative;
                    gradientZ[pixel] = (gradientZ[pixel] ?? 0) + slopeZ * derivative;
                }
            }
        });
        let variance = 0;
        for (let pixel = 0; pixel < count; pixel++) variance += (height[pixel] ?? 0) ** 2;
        const sigma = Math.sqrt(variance / count);
        let slopeSum = 0;
        for (let pixel = 0; pixel < count; pixel++) {
            const normalized = (height[pixel] ?? 0) / sigma;
            const peak = Math.exp(config.sharpness * normalized);
            const factor = (config.sharpness / sigma) * peak;
            gradientX[pixel] = (gradientX[pixel] ?? 0) * factor;
            gradientZ[pixel] = (gradientZ[pixel] ?? 0) * factor;
            slopeSum += (gradientX[pixel] ?? 0) ** 2 + (gradientZ[pixel] ?? 0) ** 2;
        }
        const scale = config.slopeRms / Math.sqrt(slopeSum / count / 2);
        const data = new Uint8Array(count * 4);
        for (let pixel = 0; pixel < count; pixel++) {
            const slopeX = (gradientX[pixel] ?? 0) * scale;
            const slopeZ = (gradientZ[pixel] ?? 0) * scale;
            const length = Math.hypot(slopeX, slopeZ, 1);
            const crest = Math.min(
                1,
                Math.max(
                    0,
                    ((height[pixel] ?? 0) / sigma - OceanSpectrumUtils._CREST_START) / OceanSpectrumUtils._CREST_RANGE
                )
            );
            data[pixel * 4] = ((-slopeX / length) * 0.5 + 0.5) * OceanSpectrumUtils._CHANNEL_MAX;
            data[pixel * 4 + 1] = ((-slopeZ / length) * 0.5 + 0.5) * OceanSpectrumUtils._CHANNEL_MAX;
            data[pixel * 4 + 2] = (1 / length) * OceanSpectrumUtils._CHANNEL_MAX;
            data[pixel * 4 + 3] = crest * crest * OceanSpectrumUtils._CHANNEL_MAX;
        }
        const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
        texture.colorSpace = NoColorSpace;
        texture.wrapS = RepeatWrapping;
        texture.wrapT = RepeatWrapping;
        texture.magFilter = LinearFilter;
        texture.minFilter = LinearMipmapLinearFilter;
        texture.generateMipmaps = true;
        texture.anisotropy = OceanSpectrumUtils._ANISOTROPY;
        texture.needsUpdate = true;
        return texture;
    }
}

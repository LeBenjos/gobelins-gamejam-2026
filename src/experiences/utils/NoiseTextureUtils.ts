import Rng from '@/tools/Rng';
import {
    CanvasTexture,
    Data3DTexture,
    LinearFilter,
    NoColorSpace,
    RedFormat,
    RepeatWrapping,
    SRGBColorSpace,
    UnsignedByteType,
} from 'three';

export default class NoiseTextureUtils {
    private static readonly _GRID_SIZE: number = 8;
    private static readonly _OCTAVES: number = 5;
    private static readonly _CHANNEL_MAX: number = 255;
    private static readonly _STREAK_STRETCH: number = 3;
    private static readonly _STREAK_GAMMA: number = 2.2;
    private static readonly _STREAK_GAIN: number = 1.9;
    private static readonly _STREAK_MIN_GREY: number = 90;
    private static readonly _PUFF_CONTRAST: number = 1.8;
    private static readonly _PUFF_THRESHOLD: number = 0.35;

    public static CreateFractal3D(size: number, period: number, octaves: number, seed: number): Data3DTexture {
        const rng = new Rng(seed);
        const lattices = Array.from({ length: octaves }, (_, octave) =>
            Float32Array.from({ length: (period << octave) ** 3 }, () => rng.next())
        );
        const data = new Uint8Array(size * size * size);
        let amplitudeSum = 0;
        for (let octave = 0; octave < octaves; octave++) amplitudeSum += 0.5 ** (octave + 1);
        for (let z = 0; z < size; z++) {
            for (let y = 0; y < size; y++) {
                for (let x = 0; x < size; x++) {
                    let value = 0;
                    lattices.forEach((lattice, octave) => {
                        const cells = period << octave;
                        value +=
                            0.5 ** (octave + 1) *
                            NoiseTextureUtils._SampleLattice3D(
                                lattice,
                                cells,
                                (x / size) * cells,
                                (y / size) * cells,
                                (z / size) * cells
                            );
                    });
                    data[x + y * size + z * size * size] = (value / amplitudeSum) * NoiseTextureUtils._CHANNEL_MAX;
                }
            }
        }
        const texture = new Data3DTexture(data, size, size, size);
        texture.format = RedFormat;
        texture.type = UnsignedByteType;
        texture.wrapS = RepeatWrapping;
        texture.wrapT = RepeatWrapping;
        texture.wrapR = RepeatWrapping;
        texture.minFilter = LinearFilter;
        texture.magFilter = LinearFilter;
        texture.generateMipmaps = false;
        texture.needsUpdate = true;
        return texture;
    }

    public static CreateStreaks(size: number, scale: number, seed: number): CanvasTexture {
        const texture = NoiseTextureUtils._CreateTexture(
            size,
            (x, y, noise) => {
                const value = noise(x * scale, y * scale * NoiseTextureUtils._STREAK_STRETCH);
                const streak = Math.pow(value, NoiseTextureUtils._STREAK_GAMMA) * NoiseTextureUtils._STREAK_GAIN;
                const grey = Math.min(
                    NoiseTextureUtils._CHANNEL_MAX,
                    NoiseTextureUtils._STREAK_MIN_GREY +
                        streak * (NoiseTextureUtils._CHANNEL_MAX - NoiseTextureUtils._STREAK_MIN_GREY)
                );
                return [grey, NoiseTextureUtils._CHANNEL_MAX];
            },
            seed
        );
        texture.wrapS = RepeatWrapping;
        texture.wrapT = RepeatWrapping;
        return texture;
    }

    public static CreateNoise(size: number, scale: number, seed: number): CanvasTexture {
        const texture = NoiseTextureUtils._CreateTexture(
            size,
            (x, y, noise) => [
                noise(x * scale, y * scale) * NoiseTextureUtils._CHANNEL_MAX,
                NoiseTextureUtils._CHANNEL_MAX,
            ],
            seed
        );
        texture.colorSpace = NoColorSpace;
        texture.wrapS = RepeatWrapping;
        texture.wrapT = RepeatWrapping;
        return texture;
    }

    public static CreatePuff(size: number, scale: number, seed: number): CanvasTexture {
        return NoiseTextureUtils._CreateTexture(
            size,
            (x, y, noise) => {
                const distance = Math.hypot(x - 0.5, y - 0.5) * 2;
                const value = noise(x * scale, y * scale);
                const density = Math.min(
                    1,
                    Math.max(0, value * NoiseTextureUtils._PUFF_CONTRAST - NoiseTextureUtils._PUFF_THRESHOLD)
                );
                const alpha = Math.max(0, 1 - distance * distance) * density;
                return [NoiseTextureUtils._CHANNEL_MAX, alpha * NoiseTextureUtils._CHANNEL_MAX];
            },
            seed
        );
    }

    private static _SampleLattice3D(lattice: Float32Array, cells: number, x: number, y: number, z: number): number {
        const at = (cellX: number, cellY: number, cellZ: number): number =>
            lattice[(cellX % cells) + (cellY % cells) * cells + (cellZ % cells) * cells * cells] ?? 0;
        const smooth = (value: number): number => value * value * (3 - 2 * value);
        const cellX = Math.floor(x);
        const cellY = Math.floor(y);
        const cellZ = Math.floor(z);
        const smoothX = smooth(x - cellX);
        const smoothY = smooth(y - cellY);
        const smoothZ = smooth(z - cellZ);
        const lerp = (from: number, to: number, ratio: number): number => from + (to - from) * ratio;
        const front = lerp(
            lerp(at(cellX, cellY, cellZ), at(cellX + 1, cellY, cellZ), smoothX),
            lerp(at(cellX, cellY + 1, cellZ), at(cellX + 1, cellY + 1, cellZ), smoothX),
            smoothY
        );
        const back = lerp(
            lerp(at(cellX, cellY, cellZ + 1), at(cellX + 1, cellY, cellZ + 1), smoothX),
            lerp(at(cellX, cellY + 1, cellZ + 1), at(cellX + 1, cellY + 1, cellZ + 1), smoothX),
            smoothY
        );
        return lerp(front, back, smoothZ);
    }

    private static _CreateTexture(
        size: number,
        getPixel: (x: number, y: number, noise: (x: number, y: number) => number) => [number, number],
        seed: number
    ): CanvasTexture {
        const noise = NoiseTextureUtils._CreateFractalNoise(seed);
        const texture = NoiseTextureUtils._CreateCanvasTexture(size, (x, y) => {
            const [grey, alpha] = getPixel(x / size, y / size, noise);
            return [grey, grey, grey, alpha];
        });
        texture.colorSpace = SRGBColorSpace;
        return texture;
    }

    private static _CreateCanvasTexture(
        size: number,
        getColor: (x: number, y: number) => [number, number, number, number]
    ): CanvasTexture {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('[NoiseTextureUtils]: no 2D context to draw the noise');
        const image = context.createImageData(size, size);
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                image.data.set(getColor(x, y), (y * size + x) * 4);
            }
        }
        context.putImageData(image, 0, 0);
        return new CanvasTexture(canvas);
    }

    private static _CreateFractalNoise(seed: number): (x: number, y: number) => number {
        const gridSize = NoiseTextureUtils._GRID_SIZE;
        const rng = new Rng(seed);
        const grid = Float32Array.from({ length: gridSize * gridSize }, () => rng.next());
        const at = (x: number, y: number): number =>
            grid[(((x % gridSize) + gridSize) % gridSize) + (((y % gridSize) + gridSize) % gridSize) * gridSize] ?? 0;
        const valueNoise = (x: number, y: number): number => {
            const cellX = Math.floor(x);
            const cellY = Math.floor(y);
            const fractionX = x - cellX;
            const fractionY = y - cellY;
            const smoothX = fractionX * fractionX * (3 - 2 * fractionX);
            const smoothY = fractionY * fractionY * (3 - 2 * fractionY);
            const top = at(cellX, cellY) * (1 - smoothX) + at(cellX + 1, cellY) * smoothX;
            const bottom = at(cellX, cellY + 1) * (1 - smoothX) + at(cellX + 1, cellY + 1) * smoothX;
            return top * (1 - smoothY) + bottom * smoothY;
        };
        return (x: number, y: number): number => {
            let value = 0;
            let amplitude = 0.5;
            let frequency = 1;
            for (let octave = 0; octave < NoiseTextureUtils._OCTAVES; octave++) {
                value += amplitude * valueNoise(x * frequency, y * frequency);
                amplitude *= 0.5;
                frequency *= 2;
            }
            return value;
        };
    }
}

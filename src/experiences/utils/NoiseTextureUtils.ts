import Rng from '@/tools/Rng';
import {
    CanvasTexture,
    Data3DTexture,
    DataTexture,
    LinearFilter,
    LinearMipmapLinearFilter,
    NoColorSpace,
    RedFormat,
    RepeatWrapping,
    RGBAFormat,
    SRGBColorSpace,
    UnsignedByteType,
} from 'three';

type Noise2D = (x: number, y: number) => number;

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
    private static readonly _CLOUD_SHAPE_PERIOD: number = 4;
    private static readonly _CLOUD_SHAPE_OCTAVES: number = 3;
    private static readonly _CLOUD_BILLOW_OCTAVES: number = 3;
    private static readonly _CLOUD_DETAIL_PERIOD: number = 8;
    private static readonly _CLOUD_DETAIL_OCTAVES: number = 3;
    private static readonly _CLOUD_WEATHER_PERIOD: number = 2;
    private static readonly _CLOUD_WEATHER_OCTAVES: number = 4;
    private static readonly _CLOUD_CHANNELS: number = 4;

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

    public static CreateClouds(size: number, seed: number): DataTexture {
        const rng = new Rng(seed);
        const createPerlin = (period: number): Noise2D => NoiseTextureUtils._CreatePerlin(period, rng);
        const createWorley = (period: number): Noise2D => NoiseTextureUtils._CreateWorley(period, rng);
        const shape = NoiseTextureUtils._CreateFbm(
            createPerlin,
            NoiseTextureUtils._CLOUD_SHAPE_PERIOD,
            NoiseTextureUtils._CLOUD_SHAPE_OCTAVES
        );
        const billows = NoiseTextureUtils._CreateFbm(
            createWorley,
            NoiseTextureUtils._CLOUD_SHAPE_PERIOD,
            NoiseTextureUtils._CLOUD_BILLOW_OCTAVES
        );
        const channels: Noise2D[] = [
            (x, y): number => {
                const lump = shape(x, y);
                const billow = billows(x, y);
                return lump + billow + lump * billow;
            },
            NoiseTextureUtils._CreateFbm(
                createWorley,
                NoiseTextureUtils._CLOUD_DETAIL_PERIOD,
                NoiseTextureUtils._CLOUD_DETAIL_OCTAVES
            ),
            NoiseTextureUtils._CreateFbm(
                createPerlin,
                NoiseTextureUtils._CLOUD_WEATHER_PERIOD,
                NoiseTextureUtils._CLOUD_WEATHER_OCTAVES
            ),
            NoiseTextureUtils._CreateFbm(
                createPerlin,
                NoiseTextureUtils._CLOUD_WEATHER_PERIOD,
                NoiseTextureUtils._CLOUD_WEATHER_OCTAVES
            ),
        ];
        const texture = new DataTexture(
            NoiseTextureUtils._FillChannels(size, channels),
            size,
            size,
            RGBAFormat,
            UnsignedByteType
        );
        texture.wrapS = RepeatWrapping;
        texture.wrapT = RepeatWrapping;
        texture.magFilter = LinearFilter;
        texture.minFilter = LinearMipmapLinearFilter;
        texture.generateMipmaps = true;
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

    private static _FillChannels(size: number, channels: Noise2D[]): Uint8Array {
        const count = NoiseTextureUtils._CLOUD_CHANNELS;
        const values = new Float32Array(size * size * count);
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                channels.forEach((channel, index) => {
                    values[(y * size + x) * count + index] = channel(x / size, y / size);
                });
            }
        }
        const data = new Uint8Array(values.length);
        channels.forEach((_, index) => {
            let min = Infinity;
            let max = -Infinity;
            for (let pixel = index; pixel < values.length; pixel += count) {
                const value = values[pixel] ?? 0;
                min = Math.min(min, value);
                max = Math.max(max, value);
            }
            const range = Math.max(max - min, Number.EPSILON);
            for (let pixel = index; pixel < values.length; pixel += count) {
                data[pixel] = (((values[pixel] ?? 0) - min) / range) * NoiseTextureUtils._CHANNEL_MAX;
            }
        });
        return data;
    }

    private static _CreateFbm(create: (period: number) => Noise2D, period: number, octaves: number): Noise2D {
        const layers = Array.from({ length: octaves }, (_, octave) => create(period << octave));
        return (x, y): number => {
            let value = 0;
            let weight = 0.5;
            let total = 0;
            for (const layer of layers) {
                value += layer(x, y) * weight;
                total += weight;
                weight *= 0.5;
            }
            return value / total;
        };
    }

    private static _CreatePerlin(period: number, rng: Rng): Noise2D {
        const angles = Array.from({ length: period * period }, () => rng.next() * Math.PI * 2);
        const gradientsX = Float32Array.from(angles, Math.cos);
        const gradientsY = Float32Array.from(angles, Math.sin);
        const fade = (value: number): number => value * value * value * (value * (value * 6 - 15) + 10);
        const lerp = (from: number, to: number, ratio: number): number => from + (to - from) * ratio;
        const corner = (cellX: number, cellY: number, offsetX: number, offsetY: number): number => {
            const index = (cellX % period) + (cellY % period) * period;
            return (gradientsX[index] ?? 0) * offsetX + (gradientsY[index] ?? 0) * offsetY;
        };
        return (x, y): number => {
            const scaledX = x * period;
            const scaledY = y * period;
            const cellX = Math.floor(scaledX);
            const cellY = Math.floor(scaledY);
            const offsetX = scaledX - cellX;
            const offsetY = scaledY - cellY;
            const top = lerp(
                corner(cellX, cellY, offsetX, offsetY),
                corner(cellX + 1, cellY, offsetX - 1, offsetY),
                fade(offsetX)
            );
            const bottom = lerp(
                corner(cellX, cellY + 1, offsetX, offsetY - 1),
                corner(cellX + 1, cellY + 1, offsetX - 1, offsetY - 1),
                fade(offsetX)
            );
            return lerp(top, bottom, fade(offsetY)) * Math.SQRT1_2 + 0.5;
        };
    }

    private static _CreateWorley(period: number, rng: Rng): Noise2D {
        const points = Float32Array.from({ length: period * period * 2 }, () => rng.next());
        const wrap = (cell: number): number => ((cell % period) + period) % period;
        return (x, y): number => {
            const scaledX = x * period;
            const scaledY = y * period;
            const cellX = Math.floor(scaledX);
            const cellY = Math.floor(scaledY);
            let nearest = 1;
            for (let neighbourY = cellY - 1; neighbourY <= cellY + 1; neighbourY++) {
                for (let neighbourX = cellX - 1; neighbourX <= cellX + 1; neighbourX++) {
                    const index = (wrap(neighbourX) + wrap(neighbourY) * period) * 2;
                    const deltaX = neighbourX + (points[index] ?? 0) - scaledX;
                    const deltaY = neighbourY + (points[index + 1] ?? 0) - scaledY;
                    nearest = Math.min(nearest, deltaX * deltaX + deltaY * deltaY);
                }
            }
            return 1 - Math.sqrt(nearest);
        };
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

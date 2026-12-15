export interface Harmonic {
    rate: number;
    phase: number;
    weight: number;
}

export default class HarmonicUtils {
    public static Sum(time: number, harmonics: readonly Harmonic[]): number {
        let sum = 0;
        for (const { rate, phase, weight } of harmonics) sum += Math.sin(time * rate + phase) * weight;
        return sum;
    }
}

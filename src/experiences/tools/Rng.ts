export default class Rng {
    private static readonly _INCREMENT: number = 0x6d2b79f5;
    private static readonly _UINT32_RANGE: number = 4294967296;
    private static readonly _INDEX_MULTIPLIER: number = 0x9e3779b1;
    private static readonly _MIX_MULTIPLIER_1: number = 0x85ebca6b;
    private static readonly _MIX_MULTIPLIER_2: number = 0xc2b2ae35;

    private _state: number;

    constructor(seed: number) {
        this._state = seed >>> 0;
    }

    public static DeriveSeed(seed: number, index: number): number {
        let hash = (seed ^ Math.imul(index | 0, Rng._INDEX_MULTIPLIER)) >>> 0;
        hash = Math.imul(hash ^ (hash >>> 16), Rng._MIX_MULTIPLIER_1);
        hash = Math.imul(hash ^ (hash >>> 13), Rng._MIX_MULTIPLIER_2);
        return (hash ^ (hash >>> 16)) >>> 0;
    }

    public reset(seed: number): void {
        this._state = seed >>> 0;
    }

    public next(): number {
        this._state = (this._state + Rng._INCREMENT) >>> 0;
        let value = this._state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / Rng._UINT32_RANGE;
    }

    public range(min: number, max: number): number {
        return min + (max - min) * this.next();
    }

    public sign(): number {
        return this.next() < 0.5 ? -1 : 1;
    }
}

import { ZoneId } from '@/constants/ZoneId';

class ZoneRegistry {
    private readonly _debugColors = new Map<ZoneId, number>();

    public init(): void {
        this._addDebugColor(ZoneId.NEUTRAL, 0x444444);
        this._addDebugColor(ZoneId.FOG, 0xcccccc);
        this._addDebugColor(ZoneId.TYPHOON, 0x3fa9f5);
        this._addDebugColor(ZoneId.GHOSTS, 0x9b59ff);
        this._addDebugColor(ZoneId.ROCKS, 0xc07a3a);
        this._addDebugColor(ZoneId.KRAKEN, 0xff3333);
    }

    private _addDebugColor(id: ZoneId, color: number): void {
        if (this._debugColors.has(id)) throw new Error(`[ZoneRegistry]: Zone '${id}' is already registered`);
        this._debugColors.set(id, color);
    }

    public getDebugColor(id: ZoneId): number {
        const color = this._debugColors.get(id);
        if (color === undefined) throw new Error(`[ZoneRegistry]: Zone '${id}' has no debug color`);
        return color;
    }
}

export default new ZoneRegistry();

import { AmbienceBedId } from '@/constants/AmbienceBedId';
import { AmbienceScatterId } from '@/constants/AmbienceScatterId';
import { SoundId } from '@/constants/SoundId';

export interface AmbienceBedData {
    soundId: SoundId;
    panDrift: number;
    panDriftSpeed: number;
}

export interface AmbienceScatterData {
    soundIds: readonly SoundId[];
    firstDelay: number;
    minInterval: number;
    maxInterval: number;
    minVolume: number;
    maxVolume: number;
    panRange: number;
    minRate: number;
    maxRate: number;
    cutoff: number;
}

class AmbienceRegistry {
    private readonly _beds = new Map<AmbienceBedId, Readonly<AmbienceBedData>>();
    private readonly _scatters = new Map<AmbienceScatterId, Readonly<AmbienceScatterData>>();

    public init(): void {
        this._addBed(AmbienceBedId.WAVES, { soundId: SoundId.AMBIENCE_WAVES, panDrift: 0.15, panDriftSpeed: 0.05 });
        this._addBed(AmbienceBedId.RAIN, { soundId: SoundId.AMBIENCE_RAIN, panDrift: 0.25, panDriftSpeed: 0.08 });
        this._addScatter(AmbienceScatterId.WHALES, {
            soundIds: [SoundId.WHALE_1, SoundId.WHALE_2, SoundId.WHALE_3, SoundId.WHALE_4],
            firstDelay: 12,
            minInterval: 18,
            maxInterval: 35,
            minVolume: 1,
            maxVolume: 1,
            panRange: 0.6,
            minRate: 0.82,
            maxRate: 0.98,
            cutoff: 1600,
        });
    }

    private _addBed(id: AmbienceBedId, data: AmbienceBedData): void {
        if (this._beds.has(id)) throw new Error(`[AmbienceRegistry]: Bed '${id}' is already registered`);
        this._beds.set(id, data);
    }

    private _addScatter(id: AmbienceScatterId, data: AmbienceScatterData): void {
        if (data.soundIds.length === 0) throw new Error(`[AmbienceRegistry]: Scatter '${id}' has no sound`);
        if (this._scatters.has(id)) throw new Error(`[AmbienceRegistry]: Scatter '${id}' is already registered`);
        this._scatters.set(id, data);
    }

    public get beds(): ReadonlyMap<AmbienceBedId, Readonly<AmbienceBedData>> {
        return this._beds;
    }

    public get scatters(): ReadonlyMap<AmbienceScatterId, Readonly<AmbienceScatterData>> {
        return this._scatters;
    }
}

export default new AmbienceRegistry();

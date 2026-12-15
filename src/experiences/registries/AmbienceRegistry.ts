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
    minInterval: number;
    maxInterval: number;
    minVolume: number;
    maxVolume: number;
    panRange: number;
}

class AmbienceRegistry {
    private readonly _beds = new Map<AmbienceBedId, Readonly<AmbienceBedData>>();
    private readonly _scatters = new Map<AmbienceScatterId, Readonly<AmbienceScatterData>>();

    public init(): void {
        this._addBed(AmbienceBedId.SEA, { soundId: SoundId.AMBIENCE_SEA, panDrift: 0.3, panDriftSpeed: 0.07 });
        this._addBed(AmbienceBedId.WIND, { soundId: SoundId.AMBIENCE_WIND, panDrift: 0.6, panDriftSpeed: 0.11 });
        this._addBed(AmbienceBedId.WATER_RUSH, {
            soundId: SoundId.AMBIENCE_WATER_RUSH,
            panDrift: 0.1,
            panDriftSpeed: 0.2,
        });
        this._addScatter(AmbienceScatterId.HULL_CREAKS, {
            soundIds: [SoundId.CREAK_1, SoundId.CREAK_2],
            minInterval: 4,
            maxInterval: 10,
            minVolume: 0.4,
            maxVolume: 1,
            panRange: 0.7,
        });
        this._addScatter(AmbienceScatterId.BUOY_BELL, {
            soundIds: [SoundId.BUOY_BELL],
            minInterval: 12,
            maxInterval: 25,
            minVolume: 0.2,
            maxVolume: 0.6,
            panRange: 1,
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

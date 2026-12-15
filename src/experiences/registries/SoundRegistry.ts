import { AudioBusId } from '@/constants/AudioBusId';
import { SoundId } from '@/constants/SoundId';
import { AssetUtils } from '@benjos/cookware';

export interface SoundData {
    path: string;
    busId: AudioBusId;
    volume: number;
    pitchVariation: number;
    priority: number;
    refDistance: number;
    duckAmount: number;
}

class SoundRegistry {
    private readonly _sounds = new Map<SoundId, Readonly<SoundData>>();

    public init(): void {
        this._add(SoundId.TEMPLATE, {
            path: AssetUtils.GetPath('sounds/template.wav'),
            busId: AudioBusId.SFX,
            volume: 1,
            pitchVariation: 0.1,
            priority: 0,
            refDistance: 5,
            duckAmount: 0.6,
        });
        this._addAmbience(SoundId.AMBIENCE_SEA, 'sounds/ambience-sea.wav', 0.8);
        this._addAmbience(SoundId.AMBIENCE_WIND, 'sounds/ambience-wind.wav', 0.4);
        this._addAmbience(SoundId.AMBIENCE_WATER_RUSH, 'sounds/ambience-water-rush.wav', 0.3);
        this._addAmbience(SoundId.CREAK_1, 'sounds/creak-1.wav', 0.5);
        this._addAmbience(SoundId.CREAK_2, 'sounds/creak-2.wav', 0.5);
        this._addAmbience(SoundId.BUOY_BELL, 'sounds/buoy-bell.wav', 0.6);
        this._add(SoundId.LIGHTHOUSE_BEACON, {
            path: AssetUtils.GetPath('sounds/lighthouse-beacon.wav'),
            busId: AudioBusId.SFX,
            volume: 1,
            pitchVariation: 0,
            priority: 1,
            refDistance: 80,
            duckAmount: 0,
        });
    }

    private _addAmbience(id: SoundId, path: string, volume: number): void {
        this._add(id, {
            path: AssetUtils.GetPath(path),
            busId: AudioBusId.AMBIENCE,
            volume,
            pitchVariation: 0.08,
            priority: 0,
            refDistance: 1,
            duckAmount: 0,
        });
    }

    private _add(id: SoundId, data: SoundData): void {
        if (this._sounds.has(id)) throw new Error(`[SoundRegistry]: Sound '${id}' is already registered`);
        this._sounds.set(id, data);
    }

    public get(id: SoundId): Readonly<SoundData> {
        const sound = this._sounds.get(id);
        if (!sound) throw new Error(`[SoundRegistry]: Sound '${id}' is not registered`);
        return sound;
    }

    public get sounds(): ReadonlyMap<SoundId, Readonly<SoundData>> {
        return this._sounds;
    }
}

export default new SoundRegistry();

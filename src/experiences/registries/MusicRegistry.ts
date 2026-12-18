import { MusicId } from '@/constants/MusicId';
import { MusicLayerId } from '@/constants/MusicLayerId';
import { AssetUtils } from '@benjos/cookware';

export interface MusicLayerData {
    id: MusicLayerId;
    path: string;
    volume: number;
    minIntensity: number;
    maxIntensity: number;
    isOccasional: boolean;
}

export interface MusicData {
    path: string;
    volume: number;
    bpm: number;
    beatsPerBar: number;
    fadeDuration: number;
    isBarSynced: boolean;
    layers: readonly MusicLayerData[];
}

class MusicRegistry {
    private readonly _musics = new Map<MusicId, Readonly<MusicData>>();

    public init(): void {
        this._add(MusicId.MUSIC_TEMPLATE_SAILING, {
            path: AssetUtils.GetPath('sounds/template-sailing.wav'),
            volume: 1,
            bpm: 90,
            beatsPerBar: 4,
            fadeDuration: 2,
            isBarSynced: true,
            layers: [
                {
                    id: MusicLayerId.MUSIC_LAYER_TEMPLATE_SAILING_PULSE,
                    path: AssetUtils.GetPath('sounds/template-sailing-pulse.wav'),
                    volume: 0.6,
                    minIntensity: 0.25,
                    maxIntensity: 0.5,
                    isOccasional: false,
                },
                {
                    id: MusicLayerId.MUSIC_LAYER_TEMPLATE_SAILING_TENSION,
                    path: AssetUtils.GetPath('sounds/template-sailing-tension.wav'),
                    volume: 0.35,
                    minIntensity: 0.6,
                    maxIntensity: 0.9,
                    isOccasional: false,
                },
            ],
        });
        this._add(MusicId.MUSIC_TEMPLATE_REPAIR, {
            path: AssetUtils.GetPath('sounds/template-repair.wav'),
            volume: 1,
            bpm: 90,
            beatsPerBar: 4,
            fadeDuration: 2,
            isBarSynced: true,
            layers: [],
        });
        this._add(MusicId.MUSIC_STRINGS, {
            path: AssetUtils.GetPath('sounds/music-strings.wav'),
            volume: 1,
            bpm: 90,
            beatsPerBar: 4,
            fadeDuration: 3,
            isBarSynced: true,
            layers: [],
        });
        this._add(MusicId.MUSIC_SAILING, {
            path: AssetUtils.GetPath('sounds/music-strings.wav'),
            volume: 0.4,
            bpm: 90,
            beatsPerBar: 4,
            fadeDuration: 3,
            isBarSynced: true,
            layers: [
                {
                    id: MusicLayerId.MUSIC_LAYER_SAILING_CHOIR,
                    path: AssetUtils.GetPath('sounds/music-choir.wav'),
                    volume: 0.7,
                    minIntensity: 0,
                    maxIntensity: 0,
                    isOccasional: true,
                },
            ],
        });
    }

    private _add(id: MusicId, data: MusicData): void {
        if (this._musics.has(id)) throw new Error(`[MusicRegistry]: Music '${id}' is already registered`);
        this._musics.set(id, data);
    }

    public get(id: MusicId): Readonly<MusicData> {
        const music = this._musics.get(id);
        if (!music) throw new Error(`[MusicRegistry]: Music '${id}' is not registered`);
        return music;
    }

    public get musics(): ReadonlyMap<MusicId, Readonly<MusicData>> {
        return this._musics;
    }
}

export default new MusicRegistry();

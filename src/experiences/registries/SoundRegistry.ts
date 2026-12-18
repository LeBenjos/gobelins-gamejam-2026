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
    private static readonly _DEFAULT_REF_DISTANCE: number = 5;

    private readonly _sounds = new Map<SoundId, Readonly<SoundData>>();

    public init(): void {
        this._addAmbience(SoundId.AMBIENCE_WAVES, 'amb_vagues_boucle.mp3', 1, 0, 0);
        this._addAmbience(SoundId.AMBIENCE_RAIN, 'amb_pluie_boucle.mp3', 1, 0, 0);
        this._addAmbience(SoundId.THUNDER_1, 'amb_tonnerre_01.mp3', 1, 0.06, 1);
        this._addAmbience(SoundId.THUNDER_2, 'amb_tonnerre_02.mp3', 1, 0.06, 1);
        this._addAmbience(SoundId.THUNDER_3, 'amb_tonnerre_03.mp3', 1, 0.06, 1);
        this._addAmbience(SoundId.THUNDER_4, 'amb_tonnerre_04.mp3', 1, 0.06, 1);
        this._addAmbience(SoundId.THUNDER_5, 'amb_tonnerre_05.mp3', 1, 0.06, 1);
        this._addAmbience(SoundId.THUNDER_6, 'amb_tonnerre_06.mp3', 1, 0.06, 1);
        this._addAmbience(SoundId.THUNDER_7, 'amb_tonnerre_07.mp3', 1, 0.06, 1);
        this._addAmbience(SoundId.WHALE_1, 'amb_baleine_01.mp3', 0.32, 0, 0);
        this._addAmbience(SoundId.WHALE_2, 'amb_baleine_02.mp3', 0.32, 0, 0);
        this._addAmbience(SoundId.WHALE_3, 'amb_baleine_03.mp3', 0.32, 0, 0);
        this._addAmbience(SoundId.WHALE_4, 'amb_baleine_04.mp3', 0.32, 0, 0);
        this._addSfx(SoundId.ENGINE_IDLE, 'bat_moteur_arret_boucle.wav', 1, 0, 0);
        this._addSfx(SoundId.ENGINE_SLOW, 'bat_moteur_lent_boucle.wav', 1, 0, 0);
        this._addSfx(SoundId.ENGINE_FAST, 'bat_moteur_rapide_boucle.wav', 1, 0, 0);
        this._addSfx(SoundId.ENGINE_DECELERATION, 'bat_moteur_deceleration_boucle.wav', 1, 0, 0);
        this._addSfx(SoundId.HULL_CREAK_1, 'bat_coque_craquement_01.mp3', 1, 0.05, 0);
        this._addSfx(SoundId.HULL_CREAK_2, 'bat_coque_craquement_02.mp3', 1, 0.05, 0);
        this._addSfx(SoundId.HULL_CREAK_3, 'bat_coque_craquement_03.mp3', 1, 0.05, 0);
        this._addSfx(SoundId.HULL_CREAK_4, 'bat_coque_craquement_04.mp3', 1, 0.05, 0);
        this._addSfx(SoundId.HULL_CREAK_5, 'bat_coque_craquement_05.mp3', 1, 0.05, 0);
        this._addSfx(SoundId.HULL_CREAK_6, 'bat_coque_craquement_06.mp3', 1, 0.05, 0);
        this._addSfx(SoundId.HULL_CREAK_7, 'bat_coque_craquement_07.mp3', 1, 0.05, 0);
        this._addSfx(SoundId.HULL_CREAK_8, 'bat_coque_craquement_08.mp3', 1, 0.05, 0);
        this._addSfx(SoundId.HORN, 'bat_corne_sonar.mp3', 0.8, 0, 2);
        this._addSfx(SoundId.ROCK_IMPACT, 'bat_impact_rocher.mp3', 1.4, 0.04, 2);
        this._addSfx(SoundId.SINK, 'bat_naufrage_explosion.mp3', 2.6, 0, 3);
        this._addSfx(SoundId.LAMP_CRANK, 'proj_manivelle_recharge_boucle.mp3', 1, 0, 0);
        this._addSfx(SoundId.LAMP_COAST, 'proj_decharge_roue_libre_boucle.mp3', 1, 0, 0);
        this._addSfx(SoundId.LAMP_LOW_CHARGE, 'proj_surchauffe_alerte.mp3', 2.2, 0, 1);
        this._addSfx(SoundId.LAMP_SQUEAK, 'proj_rotation_grincement_boucle.wav', 1, 0, 0);
        this._addSpatial(SoundId.LAMP_OVERLOAD, AudioBusId.SFX, 'proj_court_circuit.mp3', 1.3, 0.05, 2, 6);
        this._addSpatial(SoundId.LAMP_RECALIBRATED, AudioBusId.SFX, 'proj_recalibrage.wav', 1, 0.03, 1, 6);
        this._addSpatial(SoundId.TORNADO_WIND, AudioBusId.SFX, 'obs_tornade_vent_boucle.wav', 1.3, 0, 0, 14);
        this._addSpatial(SoundId.WHIRLPOOL_CHURN, AudioBusId.SFX, 'obs_tourbillon_boucle.wav', 1.2, 0, 0, 12);
        this._addSpatial(SoundId.WHIRLPOOL_SWALLOW, AudioBusId.SFX, 'obs_tourbillon_englouti.wav', 1.5, 0, 3, 10);
        this._addSpatial(SoundId.GHOST_WHISPERS, AudioBusId.SFX, 'obs_fantome_murmures_boucle.wav', 0.8, 0, 0, 7);
        this._addSpatial(SoundId.GHOST_BURN, AudioBusId.SFX, 'obs_fantome_brulure_boucle.wav', 1.1, 0, 0, 8);
        this._addSpatial(SoundId.FOG_BELL, AudioBusId.AMBIENCE, 'amb_cloche_bouee_boucle.wav', 1, 0, 0, 15);
        this._addSfx(SoundId.STORM_HEARTBEAT, 'amb_coeur_boucle.wav', 1, 0, 0);
        this._addSfx(SoundId.KRAKEN_PRESENCE, 'krk_fond.mp3', 0.6, 0, 0);
        this._addSfx(SoundId.KRAKEN_WAKE, 'krk_fond_entree_zone.mp3', 1, 0, 2, 0.35);
        this._addSfx(SoundId.KRAKEN_UNDERWATER, 'krk_kraken_sous_l_eau.mp3', 1, 0, 2, 0.35);
        this._addSpatial(SoundId.KRAKEN_EMERGE_1, AudioBusId.SFX, 'kraken_emergence_01.mp3', 0.9, 0.06, 1, 25);
        this._addSpatial(SoundId.KRAKEN_EMERGE_2, AudioBusId.SFX, 'kraken_emergence_02.mp3', 0.9, 0.06, 1, 25);
        this._addSpatial(SoundId.KRAKEN_EMERGE_3, AudioBusId.SFX, 'kraken_emergence_03.mp3', 0.9, 0.06, 1, 25);
        this._addSpatial(SoundId.KRAKEN_STREAM, AudioBusId.SFX, 'kraken_ruissellement_boucle.wav', 0.4, 0, 0, 15);
        this._addSpatial(SoundId.KRAKEN_REAR, AudioBusId.SFX, 'krk_tentacule_attaque.mp3', 1.4, 0.05, 1, 25);
        this._addSpatial(SoundId.KRAKEN_WHIP, AudioBusId.SFX, 'kraken_fouet.mp3', 1.7, 0.08, 1, 25);
        this._addSpatial(SoundId.KRAKEN_SLAM_1, AudioBusId.SFX, 'kraken_frappe_01.mp3', 1.2, 0.05, 2, 25, 0.4);
        this._addSpatial(SoundId.KRAKEN_SLAM_2, AudioBusId.SFX, 'kraken_frappe_02.mp3', 1.2, 0.05, 2, 25, 0.4);
        this._addSpatial(SoundId.KRAKEN_SLAM_3, AudioBusId.SFX, 'kraken_frappe_03.mp3', 1.2, 0.05, 2, 25, 0.4);
        this._addSpatial(SoundId.KRAKEN_SUBMERGE_1, AudioBusId.SFX, 'kraken_plongee_01.mp3', 0.95, 0.06, 1, 25);
        this._addSpatial(SoundId.KRAKEN_SUBMERGE_2, AudioBusId.SFX, 'kraken_plongee_02.mp3', 0.95, 0.06, 1, 25);
        this._addSfx(SoundId.KRAKEN_EYE_BEAT, 'kraken_oeil_battement.mp3', 1, 0.02, 2);
        this._addSfx(SoundId.KRAKEN_EYE_OPEN, 'kraken_oeil_ouverture.mp3', 1, 0, 2, 0.4);
        this._addSfx(SoundId.KRAKEN_EYE_GAZE, 'kraken_oeil_regard_boucle.wav', 0.35, 0, 0);
        this._addSfx(SoundId.KRAKEN_EYE_CLOSE, 'kraken_oeil_fermeture.mp3', 0.8, 0, 1);
        this._addSfx(SoundId.KRAKEN_ROAR, 'kraken_rugissement.mp3', 1.05, 0, 3, 0.6);
        this._addSpatial(SoundId.KRAKEN_WRAP, AudioBusId.SFX, 'kraken_etreinte.mp3', 1.4, 0.05, 2, 30);
    }

    private _addAmbience(id: SoundId, file: string, volume: number, pitchVariation: number, priority: number): void {
        this._addOnBus(
            id,
            AudioBusId.AMBIENCE,
            file,
            volume,
            pitchVariation,
            priority,
            SoundRegistry._DEFAULT_REF_DISTANCE,
            0
        );
    }

    private _addSfx(
        id: SoundId,
        file: string,
        volume: number,
        pitchVariation: number,
        priority: number,
        duckAmount = 0
    ): void {
        this._addOnBus(
            id,
            AudioBusId.SFX,
            file,
            volume,
            pitchVariation,
            priority,
            SoundRegistry._DEFAULT_REF_DISTANCE,
            duckAmount
        );
    }

    private _addSpatial(
        id: SoundId,
        busId: AudioBusId,
        file: string,
        volume: number,
        pitchVariation: number,
        priority: number,
        refDistance: number,
        duckAmount = 0
    ): void {
        this._addOnBus(id, busId, file, volume, pitchVariation, priority, refDistance, duckAmount);
    }

    private _addOnBus(
        id: SoundId,
        busId: AudioBusId,
        file: string,
        volume: number,
        pitchVariation: number,
        priority: number,
        refDistance: number,
        duckAmount: number
    ): void {
        this._add(id, {
            path: AssetUtils.GetPath(`sounds/${file}`),
            busId,
            volume,
            pitchVariation,
            priority,
            refDistance,
            duckAmount,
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

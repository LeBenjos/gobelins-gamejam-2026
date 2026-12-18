import { GameOverTextId } from '@/constants/GameOverTextId';

export interface GameOverTextData {
    header: string;
    title: string;
    paragraph: string;
}

class GameOverTextRegistry {
    private readonly _texts = new Map<GameOverTextId, Readonly<GameOverTextData>>();

    public init(): void {
        this._add(GameOverTextId.LAST_PASSAGE, {
            header: 'Perdus en mer',
            title: '“Ce fut votre dernier passage”',
            paragraph: 'Une nouvelle traversée vous attend.',
        });
        this._add(GameOverTextId.DARK_LIGHTHOUSE, {
            header: 'Perdus en mer',
            title: '“Le phare reste éteint”',
            paragraph: 'Cette nuit, d’autres navires s’échoueront.',
        });
        this._add(GameOverTextId.KEPT_BY_THE_SEA, {
            header: 'Perdus en mer',
            title: '“La mer vous a gardés”',
            paragraph: 'Reprenez la barre, le phare vous attend.',
        });
        this._add(GameOverTextId.STORM_WON, {
            header: 'Perdus en mer',
            title: '“La tempête l’emporte”',
            paragraph: 'Le phare compte encore sur vous.',
        });
    }

    private _add(id: GameOverTextId, data: GameOverTextData): void {
        if (this._texts.has(id)) throw new Error(`[GameOverTextRegistry]: Text '${id}' is already registered`);
        this._texts.set(id, data);
    }

    public get(id: GameOverTextId): Readonly<GameOverTextData> {
        const text = this._texts.get(id);
        if (!text) throw new Error(`[GameOverTextRegistry]: Text '${id}' is not registered`);
        return text;
    }
}

export default new GameOverTextRegistry();

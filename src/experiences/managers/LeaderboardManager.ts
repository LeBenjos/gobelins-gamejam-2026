import type { RecordRow } from '@/models/RecordModel';
import TimeUtils from '@/utils/TimeUtils';
import { Action } from '@benjos/cookware';
import { Axis, type AxisLeaderboard, type AxisSavedScore, type AxisSimpleKeyboard } from 'axis-api';

class LeaderboardManager {
    private static readonly _LEADERBOARD_ID: string = 'le-dernier-passage';

    declare private _leaderboard: AxisLeaderboard;
    public readonly onKeyboardInput = new Action<[string]>();
    public readonly onKeyboardValidate = new Action();

    public init(): void {
        this._leaderboard = Axis.createLeaderboard({ id: LeaderboardManager._LEADERBOARD_ID });
        Axis.virtualKeyboard.addEventListener('input', this._onKeyboardInput);
        Axis.virtualKeyboard.addEventListener('validate', this._onKeyboardValidate);
    }

    private static _ToRow(score: AxisSavedScore): RecordRow {
        return { name: score.username, seconds: -score.value, hasController: score.hasController === true };
    }

    public async getRows(): Promise<RecordRow[]> {
        const scores = await this._leaderboard.getScores();
        return scores.map((score) => LeaderboardManager._ToRow(score));
    }

    public postRow(row: RecordRow): Promise<void> {
        return this._leaderboard.postScore({
            username: row.name,
            value: -row.seconds,
            valueString: TimeUtils.FormatClock(row.seconds),
            hasController: row.hasController,
        });
    }

    public openKeyboard(maxLength: number): void {
        const keyboard = Reflect.get(Axis.virtualKeyboard, '_keyboard') as AxisSimpleKeyboard;
        keyboard.setOptions({ maxLength });
        Axis.virtualKeyboard.open();
    }

    public closeKeyboard(): void {
        if (Axis.virtualKeyboard.isOpen) Axis.virtualKeyboard.close();
    }

    private readonly _onKeyboardInput = (text: string): void => {
        this.onKeyboardInput.execute(text);
    };

    private readonly _onKeyboardValidate = (): void => {
        this.onKeyboardValidate.execute();
    };

    public get isKeyboardOpen(): boolean {
        return Axis.virtualKeyboard.isOpen;
    }
}

export default new LeaderboardManager();

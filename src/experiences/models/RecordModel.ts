import { RecordStep } from '@/constants/RecordStep';
import { Action } from '@benjos/cookware';
import type { FolderApi } from 'tweakpane';

export interface RecordRow {
    name: string;
    seconds: number;
    hasController: boolean;
}

class RecordModel {
    private static readonly _NAME_MAX_LENGTH: number = 6;
    private static readonly _DONE_STEPS: readonly RecordStep[] = [
        RecordStep.SAVED,
        RecordStep.FAILED,
        RecordStep.SKIPPED,
    ];

    private _step: RecordStep = RecordStep.SKIPPED;
    private _stepTime = 0;
    private _name = '';
    private _rows: RecordRow[] = [];
    private _playerRow: RecordRow | null = null;
    private _playerRank = -1;
    public readonly onChange = new Action();

    public reset(): void {
        this._name = '';
        this._rows = [];
        this._playerRow = null;
        this._playerRank = -1;
        this._setStep(RecordStep.SKIPPED);
    }

    public open(canRecord: boolean): void {
        this.reset();
        this._setStep(canRecord ? RecordStep.ASKING : RecordStep.SKIPPED);
    }

    private _setStep(step: RecordStep): void {
        this._step = step;
        this._stepTime = 0;
        this.onChange.execute();
    }

    public setRows(rows: readonly RecordRow[]): void {
        this._rows = [...rows];
        if (this._step === RecordStep.SAVED) this._insertPlayerRow();
        this.onChange.execute();
    }

    public accept(): void {
        if (this._step !== RecordStep.ASKING) return;
        this._setStep(RecordStep.NAMING);
    }

    public decline(): void {
        if (this._step !== RecordStep.ASKING && this._step !== RecordStep.NAMING) return;
        this._setStep(RecordStep.SKIPPED);
    }

    public type(name: string): void {
        if (this._step !== RecordStep.NAMING) return;
        this._name = name.slice(0, RecordModel._NAME_MAX_LENGTH);
        this.onChange.execute();
    }

    public submit(seconds: number, hasController: boolean): RecordRow {
        if (this._step !== RecordStep.NAMING || !this.hasName) {
            throw new Error('[RecordModel]: a record is submitted only once named');
        }
        this._playerRow = { name: this._name.trim(), seconds, hasController };
        this._setStep(RecordStep.SAVING);
        return this._playerRow;
    }

    public save(): void {
        if (this._step !== RecordStep.SAVING) return;
        this._insertPlayerRow();
        this._setStep(RecordStep.SAVED);
    }

    public fail(): void {
        if (this._step !== RecordStep.SAVING) return;
        this._setStep(RecordStep.FAILED);
    }

    private _insertPlayerRow(): void {
        const playerRow = this._playerRow;
        if (!playerRow) return;
        const rank = this._rows.findIndex((row) => row.seconds > playerRow.seconds);
        this._playerRank = rank < 0 ? this._rows.length : rank;
        this._rows.splice(this._playerRank, 0, playerRow);
    }

    public update(dt: number): void {
        this._stepTime += dt;
    }

    public getRow(rank: number): RecordRow | undefined {
        return this._rows[rank];
    }

    public setupDebug(folder: FolderApi): void {
        const recordFolder = folder.addFolder({ title: 'Record Model', expanded: false });
        recordFolder.addBinding(this, 'step', { readonly: true });
        recordFolder.addBinding(this, 'name', { readonly: true });
        recordFolder.addBinding(this, 'playerRank', { readonly: true });
    }

    public get step(): RecordStep {
        return this._step;
    }

    public get stepTime(): number {
        return this._stepTime;
    }

    public get isDone(): boolean {
        return RecordModel._DONE_STEPS.includes(this._step);
    }

    public get name(): string {
        return this._name;
    }

    public get hasName(): boolean {
        return this._name.trim().length > 0;
    }

    public get nameMaxLength(): number {
        return RecordModel._NAME_MAX_LENGTH;
    }

    public get rowCount(): number {
        return this._rows.length;
    }

    public get playerRank(): number {
        return this._playerRank;
    }
}

export default new RecordModel();

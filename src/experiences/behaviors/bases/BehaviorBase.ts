import type { FolderApi } from 'tweakpane';

export default abstract class BehaviorBase {
    private _isEnabled = true;

    public init(): void {
        this.reset();
    }

    public reset(): void {
        //
    }

    public update(_dt: number): void {
        //
    }

    public dispose(): void {
        //
    }

    public setupDebug(_folder: FolderApi): void {
        //
    }

    public get isEnabled(): boolean {
        return this._isEnabled;
    }

    public set isEnabled(isEnabled: boolean) {
        this._isEnabled = isEnabled;
    }
}

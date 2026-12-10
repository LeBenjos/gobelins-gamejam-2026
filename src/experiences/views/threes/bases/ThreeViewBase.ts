import type { ThreeViewId } from '@/constants/ViewId';
import { Object3D, type Scene } from 'three';
import type { FolderApi } from 'tweakpane';
import type ThreeActorBase from './actors/ThreeActorBase';

export default abstract class ThreeViewBase extends Object3D {
    private readonly _viewId: ThreeViewId;
    protected readonly _scene: Scene;
    private readonly _actors: ThreeActorBase[] = [];
    private _areActorsGenerated = false;
    private _debugFolder: FolderApi | null = null;

    constructor(viewId: ThreeViewId, scene: Scene) {
        super();
        this._viewId = viewId;
        this._scene = scene;
    }

    public declareAssets(): void {
        //
    }

    public init(): void {
        this.reset();
        if (!this._areActorsGenerated) {
            this._actors.push(...this._generateActors());
            this._areActorsGenerated = true;
            if (this._debugFolder) this._setupActorsDebug(this._debugFolder);
        }
        for (const actor of this._actors) actor.init();
        if (this._debugFolder) this._debugFolder.hidden = false;
    }

    public reset(): void {
        for (const actor of this._actors) actor.reset();
        if (this._debugFolder) this._debugFolder.hidden = true;
    }

    protected abstract _generateActors(): ThreeActorBase[];

    private _setupActorsDebug(folder: FolderApi): void {
        for (const actor of this._actors) actor.setupDebug(folder);
    }

    public update(dt: number): void {
        for (const actor of this._actors) actor.update(dt);
    }

    public override dispose(): void {
        for (const actor of this._actors) actor.dispose();
        super.dispose();
    }

    public setupDebug(folder: FolderApi): void {
        this._debugFolder = folder.addFolder({ title: this._viewId, expanded: false, hidden: true });
    }

    public get viewId(): ThreeViewId {
        return this._viewId;
    }
}

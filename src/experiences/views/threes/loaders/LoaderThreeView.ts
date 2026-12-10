import { ViewId } from '@/constants/ViewId';
import LoaderManager from '@/managers/LoaderManager';
import type ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import ThreeViewBase from '@/views/threes/bases/ThreeViewBase';
import type { Scene } from 'three';
import TemplateLoaderThreeActor from './actors/TemplateLoaderThreeActor';

export default class LoaderThreeView extends ThreeViewBase {
    declare private _loaderActor: TemplateLoaderThreeActor;

    constructor(scene: Scene) {
        super(ViewId.THREE_LOADER, scene);
    }

    public override init(): void {
        this.reset();
        super.init();
        this._addCallbacks();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        LoaderManager.addShowTransition(this._showTransition);
        LoaderManager.addHideTransition(this._hideTransition);
    }

    private _removeCallbacks(): void {
        LoaderManager.removeShowTransition(this._showTransition);
        LoaderManager.removeHideTransition(this._hideTransition);
    }

    protected override _generateActors(): ThreeActorBase[] {
        this._loaderActor = new TemplateLoaderThreeActor();
        this.add(this._loaderActor);
        return [this._loaderActor];
    }

    private readonly _showTransition = (): Promise<void> => {
        return this._loaderActor.material.show();
    };

    private readonly _hideTransition = (): Promise<void> => {
        return this._loaderActor.material.hide();
    };
}

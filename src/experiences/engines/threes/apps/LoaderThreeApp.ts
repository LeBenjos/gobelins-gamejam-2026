import LoaderThreeCameraController from '@/cameras/threes/LoaderThreeCameraController';
import { ViewId } from '@/constants/ViewId';
import DebugManager from '@/managers/DebugManager';
import LoaderManager from '@/managers/LoaderManager';
import LoaderThreeWebGLRenderer from '@/renderers/threes/LoaderThreeWebGLRenderer';
import LoaderThreeView from '@/views/threes/loaders/LoaderThreeView';
import { DomUtils } from '@benjos/cookware';
import { Scene } from 'three';
import type { FolderApi } from 'tweakpane';
import ThreeAppBase from './bases/ThreeAppBase';

class LoaderThreeApp extends ThreeAppBase {
    private static readonly _DEBUG_TITLE: string = 'Loader App';

    constructor() {
        super();
    }

    public override init(): void {
        super.init();
        if (DebugManager.isActive) this._setupDebug();
        this._setInitialView(ViewId.THREE_LOADER);
    }

    protected override _addCallbacks(): void {
        super._addCallbacks();
        LoaderManager.onShow.add(this._onLoaderShow);
        LoaderManager.onHideComplete.add(this._onLoaderHideComplete);
    }

    protected override _removeCallbacks(): void {
        super._removeCallbacks();
        LoaderManager.onShow.remove(this._onLoaderShow);
        LoaderManager.onHideComplete.remove(this._onLoaderHideComplete);
    }

    protected override _getDomElementContainer(): HTMLElement {
        return DomUtils.GetLoader();
    }

    protected override _generateScene(): Scene {
        return new Scene();
    }

    protected override _generateCameraController(): LoaderThreeCameraController {
        return new LoaderThreeCameraController();
    }

    protected override _generateRenderer(): LoaderThreeWebGLRenderer {
        return new LoaderThreeWebGLRenderer(this._scene, this._currentCameraController.camera, { depth: false });
    }

    protected override _declareViews(): void {
        this._viewBuilder.set(ViewId.THREE_LOADER, LoaderThreeView);
    }

    private _setupDebug(): void {
        DebugManager.addThreePerf(this._renderer, LoaderThreeApp._DEBUG_TITLE);
        const debugFolder = this._generateDebugFolder();
        this._renderer.setupDebug(debugFolder);
        this._viewsDebugFolder = debugFolder;
    }

    private _generateDebugFolder(): FolderApi {
        const debugFolder = DebugManager.addFolder(LoaderThreeApp._DEBUG_TITLE);
        debugFolder.addButton({ title: 'replayTransition' }).on('click', () => this._replayTransition());
        return debugFolder;
    }

    private _replayTransition(): void {
        if (LoaderManager.isTransitioning) return;
        void LoaderManager.loadAssetsWithTransition();
    }

    private readonly _onLoaderShow = (): void => {
        this.play();
    };

    private readonly _onLoaderHideComplete = (): void => {
        this.pause();
        this._renderer.clear();
    };
}

export default new LoaderThreeApp();

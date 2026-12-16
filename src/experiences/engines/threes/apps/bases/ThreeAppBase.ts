import type ThreeCameraControllerBase from '@/cameras/threes/bases/ThreeCameraControllerBase';
import { CameraId } from '@/constants/CameraId';
import type { ThreeViewId } from '@/constants/ViewId';
import DomResizeManager from '@/managers/doms/DomResizeManager';
import LoaderManager from '@/managers/LoaderManager';
import type ThreeRenderPipelineBase from '@/pipelines/threes/bases/ThreeRenderPipelineBase';
import TickerManager from '@/managers/TickerManager';
import type ThreeWebGPURendererBase from '@/renderers/threes/bases/ThreeWebGPURendererBase';
import type ThreeViewBase from '@/views/threes/bases/ThreeViewBase';
import { Action } from '@benjos/cookware';
import type { Object3D, Scene } from 'three';
import type { FolderApi } from 'tweakpane';

export default abstract class ThreeAppBase {
    declare protected _domElementContainer: HTMLElement;
    declare protected _scene: Scene;
    protected readonly _cameraControllers = new Map<CameraId, ThreeCameraControllerBase>();
    declare protected _currentCameraController: ThreeCameraControllerBase;
    declare protected _renderer: ThreeWebGPURendererBase;
    protected _renderPipeline?: ThreeRenderPipelineBase;
    protected _isPostProcessingActive = false;
    protected readonly _views = new Map<ThreeViewId, ThreeViewBase>();
    protected readonly _viewBuilder = new Map<ThreeViewId, new (scene: Scene) => ThreeViewBase>();
    protected _currentView: ThreeViewBase | null = null;
    protected _viewsDebugFolder: FolderApi | null = null;
    protected _isPaused = false;
    private readonly _containerObserver: ResizeObserver;

    public readonly onCameraControllerChange = new Action();
    public readonly onViewChange = new Action<[ThreeViewId]>();

    constructor() {
        this._containerObserver = new ResizeObserver(this._onResize);
    }

    public init(): void {
        this._domElementContainer = this._getDomElementContainer();
        this._scene = this._generateScene();
        this._currentCameraController = this._generateCameraController();
        this._addCameraController(this._currentCameraController);
        this._currentCameraController.enable();
        this._renderer = this._generateRenderer();
        this._domElementContainer.appendChild(this._renderer.domElement);
        void this._renderer.init();
        this._declareViews();

        this._onResize();
        this._addCallbacks();
    }

    protected abstract _getDomElementContainer(): HTMLElement;
    protected abstract _generateScene(): Scene;
    protected abstract _generateCameraController(): ThreeCameraControllerBase;
    protected abstract _generateRenderer(): ThreeWebGPURendererBase;
    protected abstract _declareViews(): void;

    protected _addCallbacks(): void {
        this._removeCallbacks();
        this._containerObserver.observe(this._domElementContainer);
        DomResizeManager.onResize.add(this._onResize);
        TickerManager.add(this._update);
    }

    protected _removeCallbacks(): void {
        this._containerObserver.unobserve(this._domElementContainer);
        DomResizeManager.onResize.remove(this._onResize);
        TickerManager.remove(this._update);
    }

    protected _generateRenderPipeline(): ThreeRenderPipelineBase {
        throw new Error('[ThreeAppBase]: this app has no render pipeline for post-processing');
    }

    protected _addCameraController(cameraController: ThreeCameraControllerBase): void {
        this._cameraControllers.set(cameraController.cameraId, cameraController);
        this._scene.add(cameraController);
    }

    protected _generateView(viewId: ThreeViewId): ThreeViewBase {
        const ViewConstructor = this._viewBuilder.get(viewId);
        if (!ViewConstructor) throw new Error(`[ThreeAppBase]: view '${viewId}' is not declared`);
        const view = new ViewConstructor(this._scene);
        view.declareAssets();
        if (this._viewsDebugFolder) view.setupDebug(this._viewsDebugFolder);
        this._views.set(viewId, view);
        return view;
    }

    protected _setInitialView(viewId: ThreeViewId): void {
        const view = this._generateView(viewId);
        this._currentView = view;
        view.init();
        this._scene.add(view);
        this.onViewChange.execute(view.viewId);
    }

    public async setCurrentView(viewId: ThreeViewId): Promise<void> {
        if (LoaderManager.isTransitioning) return;
        if (this._currentView?.viewId === viewId) return;
        const view = this.getViewById(viewId) ?? this._generateView(viewId);
        await LoaderManager.loadAssetsWithTransition(this._swapView.bind(this, view));
    }

    private async _swapView(view: ThreeViewBase): Promise<void> {
        if (this._currentView) this._leaveView(this._currentView);
        this._currentView = view;
        view.init();
        await this._renderer.compileAsync(view, this._currentCameraController.camera, this._scene);
        this._scene.add(this._currentView);
        this._warmUpView(view);
        this.onViewChange.execute(view.viewId);
    }

    private _warmUpView(view: ThreeViewBase): void {
        const culledObjects: Object3D[] = [];
        view.traverse((object) => {
            if (!object.frustumCulled) return;
            object.frustumCulled = false;
            culledObjects.push(object);
        });
        this._render(0);
        for (const object of culledObjects) object.frustumCulled = true;
    }

    public getViewById(viewId: ThreeViewId): ThreeViewBase | null {
        return this._views.get(viewId) ?? null;
    }

    public play(): void {
        if (!this._isPaused) return;
        this._isPaused = false;
        TickerManager.add(this._update);
    }

    public pause(): void {
        if (this._isPaused) return;
        this._isPaused = true;
        TickerManager.remove(this._update);
    }

    public setIsPostProcessingActive(isActive: boolean): void {
        if (isActive && !this._renderPipeline) this._renderPipeline = this._generateRenderPipeline();
        this._isPostProcessingActive = isActive;
    }

    public setCurrentCameraController(cameraId: CameraId): void {
        const cameraController = this._cameraControllers.get(cameraId);
        if (!cameraController) throw new Error(`[ThreeAppBase]: No cameraController with id '${cameraId}'`);
        this._currentCameraController.disable();
        this._currentCameraController = cameraController;
        this._currentCameraController.enable();
        this._renderer.setCamera(this._currentCameraController.camera);
        if (this._renderPipeline) this._renderPipeline.setCamera(this._currentCameraController.camera);
        this._onResize();
        this.onCameraControllerChange.execute();
    }

    private _leaveView(view: ThreeViewBase): void {
        this._scene.remove(view);
        view.reset();
        view.dispose();
    }

    protected readonly _onResize = (): void => {
        const { clientWidth, clientHeight } = this._domElementContainer;
        if (clientWidth === 0 || clientHeight === 0) return;
        this._currentCameraController.resize(clientWidth / clientHeight);
        this._renderer.resize(clientWidth, clientHeight);
        if (!this._isPaused) this._render(0);
    };

    private readonly _update = (dt: number): void => {
        this._currentCameraController.update(dt);
        this._currentView?.update(dt);
        this._render(dt);
    };

    protected _render(dt: number): void {
        if (!this._renderer.initialized) return;
        if (this._renderPipeline && this._isPostProcessingActive) {
            this._renderPipeline.update(dt);
        } else {
            this._renderer.update(dt);
        }
    }

    public get domElementContainer(): HTMLElement {
        return this._domElementContainer;
    }

    public get scene(): Scene {
        return this._scene;
    }

    public get renderer(): ThreeWebGPURendererBase {
        return this._renderer;
    }

    public get renderPipeline(): ThreeRenderPipelineBase | undefined {
        return this._renderPipeline;
    }

    public get isPostProcessingActive(): boolean {
        return this._isPostProcessingActive;
    }

    public get currentCameraController(): ThreeCameraControllerBase {
        return this._currentCameraController;
    }

    public get currentView(): ThreeViewBase | null {
        return this._currentView;
    }

    public get isPaused(): boolean {
        return this._isPaused;
    }
}

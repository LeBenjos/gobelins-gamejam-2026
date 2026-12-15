import type DebugThreeCameraController from '@/cameras/threes/DebugThreeCameraController';
import GameThreeCameraController from '@/cameras/threes/GameThreeCameraController';
import MainThreeCameraController from '@/cameras/threes/MainThreeCameraController';
import { CameraId } from '@/constants/CameraId';
import { ViewId, type ThreeViewId } from '@/constants/ViewId';
import AudioManager from '@/managers/AudioManager';
import DebugManager from '@/managers/DebugManager';
import DomKeyboardManager from '@/managers/doms/DomKeyboardManager';
import ThreeCameraManager from '@/managers/threes/ThreeCameraManager';
import type ThreeRenderPipelineBase from '@/pipelines/threes/bases/ThreeRenderPipelineBase';
import MainThreeRenderPipeline from '@/pipelines/threes/MainThreeRenderPipeline';
import MainThreeWebGPURenderer from '@/renderers/threes/MainThreeWebGPURenderer';
import GameThreeView from '@/views/threes/worlds/GameThreeView';
import InputsThreeView from '@/views/threes/worlds/InputsThreeView';
import { DomUtils } from '@benjos/cookware';
import { KeyboardCode } from '@benjos/spices';
import { MeshStandardMaterial, Scene } from 'three';
import type { FolderApi } from 'tweakpane';
import ThreeAppBase from './bases/ThreeAppBase';

class MainThreeApp extends ThreeAppBase {
    private static readonly _DEBUG_TITLE: string = 'Main App';
    private static readonly _DEBUG_WIREFRAME_MATERIAL_COLOR: number = 0x3f79f3;
    private static readonly _TOGGLE_DEBUG_CAMERA_KEYS: string[] = [KeyboardCode.SHIFT_LEFT, KeyboardCode.KEY_C];
    private static readonly _TOGGLE_WIREFRAME_KEYS: string[] = [KeyboardCode.SHIFT_LEFT, KeyboardCode.KEY_W];
    private static readonly _DEFAULT_IS_POST_PROCESSING_ACTIVE: boolean = true;
    private static readonly _VIEW_CAMERA_IDS: ReadonlyMap<ThreeViewId, CameraId> = new Map<ThreeViewId, CameraId>([
        [ViewId.THREE_GAME, CameraId.THREE_GAME],
        [ViewId.THREE_INPUTS, CameraId.THREE_MAIN],
    ]);

    declare private _gameCameraController: GameThreeCameraController;
    declare private _debugWireframeMaterial: MeshStandardMaterial;
    declare private _debugPreviousCameraId: CameraId;
    private _debugCameraControllerClass: typeof DebugThreeCameraController | null = null;
    private readonly _debugRenderInfo = { drawCalls: 0, triangles: 0 };

    constructor() {
        super();
    }

    public async load(): Promise<void> {
        if (DebugManager.isActive) await this._loadDebug();
    }

    public override init(): void {
        super.init();
        ThreeCameraManager.setCamera(this._currentCameraController.camera);
        this._gameCameraController = this._generateGameCameraController();
        this.setIsPostProcessingActive(MainThreeApp._DEFAULT_IS_POST_PROCESSING_ACTIVE);
        AudioManager.setListener(this._currentCameraController.camera);

        if (DebugManager.isActive) this._setupDebug();
    }

    protected override _addCallbacks(): void {
        super._addCallbacks();
        this.onViewChange.add(this._onViewChange);
        this.onCameraControllerChange.add(this._onCameraControllerChange);
        if (DebugManager.isActive) DomKeyboardManager.onKeyDown.add(this._onKeyDown);
    }

    protected override _removeCallbacks(): void {
        super._removeCallbacks();
        this.onViewChange.remove(this._onViewChange);
        this.onCameraControllerChange.remove(this._onCameraControllerChange);
        DomKeyboardManager.onKeyDown.remove(this._onKeyDown);
    }

    protected override _getDomElementContainer(): HTMLElement {
        return DomUtils.GetApp();
    }

    protected override _generateScene(): Scene {
        return new Scene();
    }

    protected override _generateCameraController(): MainThreeCameraController {
        return new MainThreeCameraController();
    }

    protected override _generateRenderer(): MainThreeWebGPURenderer {
        return new MainThreeWebGPURenderer(this._scene, this._currentCameraController.camera, { antialias: true });
    }

    private _generateGameCameraController(): GameThreeCameraController {
        const gameCameraController = new GameThreeCameraController();
        this._addCameraController(gameCameraController);
        return gameCameraController;
    }

    protected override _declareViews(): void {
        this._viewBuilder.set(ViewId.THREE_GAME, GameThreeView);
        this._viewBuilder.set(ViewId.THREE_INPUTS, InputsThreeView);
    }

    protected override _generateRenderPipeline(): ThreeRenderPipelineBase {
        return new MainThreeRenderPipeline(this._renderer, this._scene, this._currentCameraController.camera);
    }

    protected override _render(dt: number): void {
        super._render(dt);
        if (DebugManager.isActive) this._copyDebugRenderInfo();
    }

    private _copyDebugRenderInfo(): void {
        this._debugRenderInfo.drawCalls = this._renderer.info.render.drawCalls;
        this._debugRenderInfo.triangles = this._renderer.info.render.triangles;
    }

    private async _loadDebug(): Promise<void> {
        const { default: DebugCameraController } = await import('@/cameras/threes/DebugThreeCameraController');
        this._debugCameraControllerClass = DebugCameraController;
    }

    private _setupDebug(): void {
        window.mainThreeApp = this;

        this._debugWireframeMaterial = this._generateDebugWireframeMaterial();
        this._addCameraController(this._generateDebugCameraController());
        DebugManager.addStats(this._renderer, MainThreeApp._DEBUG_TITLE);

        const debugFolder = this._generateDebugFolder();
        this._renderer.setupDebug(debugFolder);
        if (this._renderPipeline) this._renderPipeline.setupDebug(debugFolder);
        this._gameCameraController.setupDebug(debugFolder);
        this._viewsDebugFolder = this._generateViewsDebugFolder(debugFolder);
    }

    private _generateDebugWireframeMaterial(): MeshStandardMaterial {
        return new MeshStandardMaterial({
            wireframe: true,
            color: MainThreeApp._DEBUG_WIREFRAME_MATERIAL_COLOR,
        });
    }

    private _generateDebugCameraController(): DebugThreeCameraController {
        if (!this._debugCameraControllerClass)
            throw new Error('[MainThreeApp]: the debug camera needs #debug and MainThreeApp.load() to have run');
        return new this._debugCameraControllerClass(this._scene, this._renderer.domElement);
    }

    private _generateDebugFolder(): FolderApi {
        const debugFolder = DebugManager.addFolder(MainThreeApp._DEBUG_TITLE);
        const postProcessingState = { active: this._isPostProcessingActive };
        debugFolder
            .addBinding(postProcessingState, 'active', { label: 'postProcessing' })
            .on('change', (event) => this.setIsPostProcessingActive(event.value));
        debugFolder.addBinding(this._debugRenderInfo, 'drawCalls', {
            readonly: true,
            format: (value: number) => value.toFixed(0),
        });
        debugFolder.addBinding(this._debugRenderInfo, 'triangles', {
            readonly: true,
            format: (value: number) => value.toFixed(0),
        });
        debugFolder
            .addButton({ title: 'toggleDebugCamera', label: 'Shift+C' })
            .on('click', () => this._toggleDebugCamera());
        debugFolder
            .addButton({ title: 'toggleWireframe', label: 'Shift+W' })
            .on('click', () => this._toggleWireframe());
        return debugFolder;
    }

    private _generateViewsDebugFolder(folder: FolderApi): FolderApi {
        const viewsFolder = folder.addFolder({ title: 'Views', expanded: false });
        viewsFolder.addButton({ title: 'resetCurrentView' }).on('click', () => this._currentView?.init());
        return viewsFolder;
    }

    private readonly _onCameraControllerChange = (): void => {
        ThreeCameraManager.setCamera(this._currentCameraController.camera);
    };

    private readonly _onViewChange = (viewId: ThreeViewId): void => {
        const cameraId = MainThreeApp._VIEW_CAMERA_IDS.get(viewId);
        if (!cameraId) throw new Error(`[MainThreeApp]: no camera declared for view '${viewId}'`);
        this.setCurrentCameraController(cameraId);
    };

    private readonly _onCameraControllerChange = (): void => {
        AudioManager.setListener(this._currentCameraController.camera);
    };

    private readonly _onKeyDown = (e: KeyboardEvent): void => {
        if (e.repeat) return;
        if (DomKeyboardManager.areAllKeysDown(MainThreeApp._TOGGLE_DEBUG_CAMERA_KEYS)) {
            this._toggleDebugCamera();
        } else if (DomKeyboardManager.areAllKeysDown(MainThreeApp._TOGGLE_WIREFRAME_KEYS)) {
            this._toggleWireframe();
        }
    };

    private _toggleDebugCamera(): void {
        if (this._currentCameraController.cameraId !== CameraId.THREE_DEBUG)
            this._debugPreviousCameraId = this._currentCameraController.cameraId;
        this.setCurrentCameraController(
            this._currentCameraController.cameraId === CameraId.THREE_DEBUG
                ? this._debugPreviousCameraId
                : CameraId.THREE_DEBUG
        );
    }

    private _toggleWireframe(): void {
        if (this._scene.overrideMaterial === null) {
            this._scene.overrideMaterial = this._debugWireframeMaterial;
        } else {
            this._scene.overrideMaterial = null;
        }
    }
}

export type { MainThreeApp };
export default new MainThreeApp();

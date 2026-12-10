import type DebugThreeCameraController from '@/cameras/threes/DebugThreeCameraController';
import MainThreeCameraController from '@/cameras/threes/MainThreeCameraController';
import type ThreeEffectComposerBase from '@/composers/threes/bases/ThreeEffectComposerBase';
import MainThreeEffectComposer from '@/composers/threes/MainThreeEffectComposer';
import { CameraId } from '@/constants/CameraId';
import { ViewId } from '@/constants/ViewId';
import DebugManager from '@/managers/DebugManager';
import DomKeyboardManager from '@/managers/doms/DomKeyboardManager';
import MainThreeWebGLRenderer from '@/renderers/threes/MainThreeWebGLRenderer';
import World1ThreeView from '@/views/threes/worlds/World1ThreeView';
import World2ThreeView from '@/views/threes/worlds/World2ThreeView';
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
    private static readonly _DEFAULT_IS_POST_PROCESSING_ACTIVE: boolean = false;

    declare private _debugWireframeMaterial: MeshStandardMaterial;
    declare private _debugPreviousCameraId: CameraId;
    private _debugCameraControllerClass: typeof DebugThreeCameraController | null = null;

    constructor() {
        super();
    }

    public async load(): Promise<void> {
        if (DebugManager.isActive) await this._loadDebug();
    }

    public override init(): void {
        super.init();
        this.setIsPostProcessingActive(MainThreeApp._DEFAULT_IS_POST_PROCESSING_ACTIVE);

        if (DebugManager.isActive) this._setupDebug();
    }

    protected override _addCallbacks(): void {
        super._addCallbacks();
        if (DebugManager.isActive) DomKeyboardManager.onKeyDown.add(this._onKeyDown);
    }

    protected override _removeCallbacks(): void {
        super._removeCallbacks();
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

    protected override _generateRenderer(): MainThreeWebGLRenderer {
        return new MainThreeWebGLRenderer(this._scene, this._currentCameraController.camera, { antialias: true });
    }

    protected override _declareViews(): void {
        this._viewBuilder.set(ViewId.THREE_WORLD_1, World1ThreeView);
        this._viewBuilder.set(ViewId.THREE_WORLD_2, World2ThreeView);
    }

    protected override _generateComposer(): ThreeEffectComposerBase {
        return new MainThreeEffectComposer(this._renderer, this._scene, this._currentCameraController.camera);
    }

    private async _loadDebug(): Promise<void> {
        const { default: DebugCameraController } = await import('@/cameras/threes/DebugThreeCameraController');
        this._debugCameraControllerClass = DebugCameraController;
    }

    private _setupDebug(): void {
        window.mainThreeApp = this;

        this._debugWireframeMaterial = this._generateDebugWireframeMaterial();
        this._addCameraController(this._generateDebugCameraController());
        DebugManager.addThreePerf(this._renderer, MainThreeApp._DEBUG_TITLE);

        const debugFolder = this._generateDebugFolder();
        this._renderer.setupDebug(debugFolder);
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
        viewsFolder
            .addButton({ title: 'switchWorld1' })
            .on('click', () => void this.setCurrentView(ViewId.THREE_WORLD_1));
        viewsFolder
            .addButton({ title: 'switchWorld2' })
            .on('click', () => void this.setCurrentView(ViewId.THREE_WORLD_2));
        return viewsFolder;
    }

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

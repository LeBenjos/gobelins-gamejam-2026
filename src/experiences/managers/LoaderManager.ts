import { Action } from '@benjos/cookware';
import AudioManager from './AudioManager';
import ThreeAssetManager from './threes/ThreeAssetManager';
import TickerManager from './TickerManager';

type LoaderTransition = () => Promise<void>;

class LoaderManager {
    private static readonly _MIN_LOAD_DURATION: number = 0.5;
    private static readonly _PROGRESS_SMOOTHING: number = 10;
    private static readonly _PROGRESS_COMPLETE_THRESHOLD: number = 0.99;

    private _progress = 0;
    private _assetProgress = 0;
    private _isTransitioning = false;
    private _elapsedTime = 0;
    private _areAssetsLoaded = false;
    private _pendingAssetsWait: { resolve: () => void; reject: (error: Error) => void } | null = null;
    private readonly _showTransitions = new Set<LoaderTransition>();
    private readonly _hideTransitions = new Set<LoaderTransition>();

    public readonly onBeginLoad = new Action();
    public readonly onProgress = new Action();
    public readonly onFinishLoad = new Action();
    public readonly onError = new Action<[Error]>();
    public readonly onShow = new Action();
    public readonly onShowComplete = new Action();
    public readonly onHide = new Action();
    public readonly onHideComplete = new Action();

    public init(): void {
        this._addCallbacks();
    }

    public addShowTransition(transition: LoaderTransition): void {
        this._showTransitions.add(transition);
    }

    public removeShowTransition(transition: LoaderTransition): void {
        this._showTransitions.delete(transition);
    }

    public addHideTransition(transition: LoaderTransition): void {
        this._hideTransitions.add(transition);
    }

    public removeHideTransition(transition: LoaderTransition): void {
        this._hideTransitions.delete(transition);
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        ThreeAssetManager.onLoad.add(this._onAssetLoad);
        ThreeAssetManager.onProgress.add(this._onAssetProgress);
        ThreeAssetManager.onError.add(this._onAssetError);
        AudioManager.onLoad.add(this._onAssetLoad);
        AudioManager.onProgress.add(this._onAssetProgress);
        AudioManager.onError.add(this._onAssetError);
    }

    private _removeCallbacks(): void {
        ThreeAssetManager.onLoad.remove(this._onAssetLoad);
        ThreeAssetManager.onProgress.remove(this._onAssetProgress);
        ThreeAssetManager.onError.remove(this._onAssetError);
        AudioManager.onLoad.remove(this._onAssetLoad);
        AudioManager.onProgress.remove(this._onAssetProgress);
        AudioManager.onError.remove(this._onAssetError);
    }

    private _beginLoad(): void {
        ThreeAssetManager.beginLoad();
        AudioManager.beginLoad();
        this.onBeginLoad.execute();
    }

    private _finishLoad(): void {
        ThreeAssetManager.finishLoad();
        AudioManager.finishLoad();
        this._areAssetsLoaded = true;
        this.onFinishLoad.execute();
    }

    private async _showLoader(): Promise<void> {
        this.onShow.execute();
        await Promise.all([...this._showTransitions].map((transition) => transition()));
        this.onShowComplete.execute();
    }

    private async _hideLoader(): Promise<void> {
        this.onHide.execute();
        await Promise.all([...this._hideTransitions].map((transition) => transition()));
        this.onHideComplete.execute();
    }

    private readonly _onTransitionTick = (dt: number): void => {
        this._elapsedTime += dt;
        const timerProgress = Math.min(this._elapsedTime / LoaderManager._MIN_LOAD_DURATION, 1);

        const assetProgress = this._areAssetsLoaded ? 1 : this._assetProgress;
        const targetProgress = Math.min(timerProgress, assetProgress);
        const smoothing = 1 - Math.exp(-LoaderManager._PROGRESS_SMOOTHING * dt);
        this._progress = Math.max(this._progress, this._progress + (targetProgress - this._progress) * smoothing);
        this.onProgress.execute();

        const isProgressComplete = this._progress >= LoaderManager._PROGRESS_COMPLETE_THRESHOLD;
        if (timerProgress >= 1 && this._areAssetsLoaded && isProgressComplete) {
            this._progress = 1;
            this.onProgress.execute();
            TickerManager.remove(this._onTransitionTick);
            this._pendingAssetsWait?.resolve();
            this._pendingAssetsWait = null;
        }
    };

    public async loadAssetsWithTransition(onReady?: () => void | Promise<void>): Promise<void> {
        if (this._isTransitioning) throw new Error('[LoaderManager]: a transition is already running');
        this._isTransitioning = true;
        try {
            const hasAssetsToLoad = !this._checkIsLoaded();
            this._progress = 0;
            this._elapsedTime = 0;
            this._areAssetsLoaded = !hasAssetsToLoad;
            this._refreshAssetProgress();
            this.onProgress.execute();

            if (hasAssetsToLoad) this._beginLoad();
            await Promise.all([this._showLoader(), this._waitForAssets()]);

            if (onReady) await onReady();
            await this._waitForNextFrame();

            await this._hideLoader();
        } catch (error) {
            this.onError.execute(error instanceof Error ? error : new Error(String(error)));
            throw error;
        } finally {
            TickerManager.remove(this._onTransitionTick);
            this._pendingAssetsWait = null;
            this._isTransitioning = false;
        }
    }

    private _waitForAssets(): Promise<void> {
        return new Promise<void>((resolve, reject) => {
            this._pendingAssetsWait = { resolve, reject };
            TickerManager.add(this._onTransitionTick);
        });
    }

    private _waitForNextFrame(): Promise<void> {
        return new Promise<void>((resolve) => {
            const onFrame = (): void => {
                TickerManager.remove(onFrame);
                resolve();
            };
            TickerManager.add(onFrame);
        });
    }

    private readonly _onAssetLoad = (): void => {
        this._refreshAssetProgress();
        if (this._checkIsLoaded()) this._finishLoad();
    };

    private readonly _onAssetError = (error: Error): void => {
        TickerManager.remove(this._onTransitionTick);
        if (!this._pendingAssetsWait) {
            console.error(error);
            return;
        }
        this._pendingAssetsWait.reject(error);
        this._pendingAssetsWait = null;
    };

    private _checkIsLoaded(): boolean {
        if (!ThreeAssetManager.isLoaded) return false;
        if (!AudioManager.isLoaded) return false;
        return true;
    }

    private readonly _onAssetProgress = (): void => {
        this._refreshAssetProgress();
    };

    private _refreshAssetProgress(): void {
        this._assetProgress = Math.min(ThreeAssetManager.progress, AudioManager.progress);
    }

    public get isLoaded(): boolean {
        return this._checkIsLoaded();
    }

    public get isTransitioning(): boolean {
        return this._isTransitioning;
    }

    public get progress(): number {
        return this._progress;
    }
}

export default new LoaderManager();

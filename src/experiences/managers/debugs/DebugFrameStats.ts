import DomResizeManager from '@/managers/doms/DomResizeManager';
import TickerManager from '@/managers/TickerManager';
import type { FolderApi } from 'tweakpane';

export default class DebugFrameStats {
    private static readonly _WINDOW_MS: number = 1000;
    private static readonly _DROPPED_FRAME_INTERVAL_RATIO: number = 1.5;

    private readonly _stats = { refreshRate: 0, frameBudget: 0, frameJs: 0, frameJsMax: 0, droppedFrames: 0 };
    private readonly _frameIntervals: number[] = [];
    private readonly _frameJsTimes: number[] = [];
    private _frameStartTime = 0;
    private _windowStartTime = 0;
    private _frameBudget = Infinity;
    private _debugFolder: FolderApi | null = null;

    public init(): void {
        this.reset();
        this._frameStartTime = performance.now();
        this._windowStartTime = this._frameStartTime;
        this._addCallbacks();
    }

    public reset(): void {
        this._removeCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        DomResizeManager.onResize.add(this._onResize);
        TickerManager.onBeforeTick.add(this._onBeforeTick);
        TickerManager.onAfterTick.add(this._onAfterTick);
    }

    private _removeCallbacks(): void {
        DomResizeManager.onResize.remove(this._onResize);
        TickerManager.onBeforeTick.remove(this._onBeforeTick);
        TickerManager.onAfterTick.remove(this._onAfterTick);
    }

    private _refresh(now: number): void {
        if (now - this._windowStartTime < DebugFrameStats._WINDOW_MS) return;
        const sortedIntervals = [...this._frameIntervals].sort((a, b) => a - b);
        const medianInterval = sortedIntervals[Math.floor(sortedIntervals.length / 2)] ?? this._frameBudget;
        this._frameBudget = Math.min(this._frameBudget, medianInterval);
        const droppedFrameInterval = this._frameBudget * DebugFrameStats._DROPPED_FRAME_INTERVAL_RATIO;
        const frameJsTotal = this._frameJsTimes.reduce((total, time) => total + time, 0);

        this._stats.refreshRate = 1000 / this._frameBudget;
        this._stats.frameBudget = this._frameBudget;
        this._stats.frameJs = frameJsTotal / this._frameJsTimes.length;
        this._stats.frameJsMax = Math.max(...this._frameJsTimes);
        this._stats.droppedFrames = this._frameIntervals.filter((interval) => interval > droppedFrameInterval).length;
        this._debugFolder?.refresh();

        this._frameIntervals.length = 0;
        this._frameJsTimes.length = 0;
        this._windowStartTime = now;
    }

    private readonly _onResize = (): void => {
        this._frameBudget = Infinity;
        this._frameIntervals.length = 0;
        this._frameJsTimes.length = 0;
        this._windowStartTime = performance.now();
    };

    private readonly _onBeforeTick = (): void => {
        const now = performance.now();
        this._frameIntervals.push(now - this._frameStartTime);
        this._frameStartTime = now;
    };

    private readonly _onAfterTick = (): void => {
        const now = performance.now();
        this._frameJsTimes.push(now - this._frameStartTime);
        this._refresh(now);
    };

    public setupDebug(folder: FolderApi): void {
        this._debugFolder = folder;
        folder.addBinding(this._stats, 'refreshRate', {
            readonly: true,
            interval: 0,
            format: (value: number) => `${value.toFixed(0)} Hz`,
        });
        folder.addBinding(this._stats, 'frameBudget', {
            readonly: true,
            interval: 0,
            format: (value: number) => `${value.toFixed(1)} ms`,
        });
        folder.addBinding(this._stats, 'frameJs', {
            readonly: true,
            interval: 0,
            format: (value: number) => `${value.toFixed(1)} ms`,
        });
        folder.addBinding(this._stats, 'frameJsMax', {
            readonly: true,
            interval: 0,
            format: (value: number) => `${value.toFixed(1)} ms`,
        });
        folder.addBinding(this._stats, 'droppedFrames', {
            readonly: true,
            interval: 0,
            format: (value: number) => value.toFixed(0),
        });
    }
}

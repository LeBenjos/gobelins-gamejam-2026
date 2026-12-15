import TickerManager from '@/managers/TickerManager';
import type Stats from 'stats-gl';
import type { WebGPURenderer } from 'three/webgpu';

export default class DebugStats {
    private static readonly _CONTAINER_CLASS_NAME: string = 'debug-perfs';
    private static readonly _STATS_CLASS_NAME: string = 'debug-perf';
    private static readonly _STATS_TITLE_CLASS_NAME: string = 'debug-perf-title';
    private static readonly _STATS_POSITION: string = 'relative';

    private readonly _statsClass: typeof Stats;
    private readonly _container: HTMLElement;
    private readonly _stats = new Map<WebGPURenderer, Stats>();
    private readonly _statsElements = new Map<WebGPURenderer, HTMLElement>();
    private readonly _statsRenderCalls = new Map<WebGPURenderer, number>();

    constructor(statsClass: typeof Stats) {
        this._statsClass = statsClass;
        this._container = this._generateContainer();
    }

    public init(): void {
        this.reset();
        this._addCallbacks();
    }

    public reset(): void {
        this._removeCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        TickerManager.add(this._update);
    }

    private _removeCallbacks(): void {
        TickerManager.remove(this._update);
    }

    private _generateContainer(): HTMLElement {
        const container = document.createElement('div');
        container.classList.add(DebugStats._CONTAINER_CLASS_NAME);
        document.body.appendChild(container);
        return container;
    }

    public add(renderer: WebGPURenderer, title: string): void {
        const element = this._generateStatsElement(title);
        this._statsElements.set(renderer, element);
        this._stats.set(renderer, this._generateStats(renderer, element));
    }

    private _generateStatsElement(title: string): HTMLElement {
        const element = document.createElement('div');
        element.classList.add(DebugStats._STATS_CLASS_NAME);
        const titleElement = document.createElement('p');
        titleElement.classList.add(DebugStats._STATS_TITLE_CLASS_NAME);
        titleElement.textContent = title;
        element.appendChild(titleElement);
        this._container.appendChild(element);
        return element;
    }

    private _generateStats(renderer: WebGPURenderer, element: HTMLElement): Stats {
        const stats = new this._statsClass({ trackGPU: true });
        stats.dom.style.position = DebugStats._STATS_POSITION;
        element.appendChild(stats.dom);
        void stats.init(renderer);
        return stats;
    }

    public setIsHidden(isHidden: boolean): void {
        this._container.hidden = isHidden;
    }

    private _refreshVisibility(): void {
        for (const [renderer, element] of this._statsElements) {
            const renderCalls = renderer.info.render.calls;
            element.hidden = renderCalls === this._statsRenderCalls.get(renderer);
            this._statsRenderCalls.set(renderer, renderCalls);
        }
    }

    private readonly _update = (): void => {
        for (const [renderer, stats] of this._stats) {
            if (renderer.initialized) void renderer.resolveTimestampsAsync();
            stats.update();
        }
        this._refreshVisibility();
    };
}

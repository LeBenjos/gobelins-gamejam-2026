import TickerManager from '@/managers/TickerManager';
import type { WebGLRenderer } from 'three';
import type { ThreePerf } from 'three-perf';

export default class DebugThreePerfs {
    private static readonly _CONTAINER_CLASS_NAME: string = 'debug-perfs';
    private static readonly _THREE_PERF_CLASS_NAME: string = 'debug-perf';
    private static readonly _THREE_PERF_TITLE_CLASS_NAME: string = 'debug-perf-title';
    private static readonly _CPU_STARTED_MARK: string = 'cpu-started';
    private static readonly _CPU_FINISHED_MARK: string = 'cpu-finished';
    private static readonly _CPU_DURATION_MEASURE: string = 'cpu-duration';

    private readonly _threePerfClass: typeof ThreePerf;
    private readonly _container: HTMLElement;
    private readonly _threePerfs = new Map<WebGLRenderer, ThreePerf>();
    private readonly _threePerfElements = new Map<WebGLRenderer, HTMLElement>();
    private readonly _threePerfFrames = new Map<WebGLRenderer, number>();

    constructor(threePerfClass: typeof ThreePerf) {
        this._threePerfClass = threePerfClass;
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
        container.classList.add(DebugThreePerfs._CONTAINER_CLASS_NAME);
        document.body.appendChild(container);
        return container;
    }

    public add(renderer: WebGLRenderer, title: string): void {
        const element = this._generateThreePerfElement(title);
        this._threePerfElements.set(renderer, element);
        this._threePerfs.set(renderer, this._generateThreePerf(renderer, element));
    }

    private _generateThreePerfElement(title: string): HTMLElement {
        const element = document.createElement('div');
        element.classList.add(DebugThreePerfs._THREE_PERF_CLASS_NAME);
        const titleElement = document.createElement('p');
        titleElement.classList.add(DebugThreePerfs._THREE_PERF_TITLE_CLASS_NAME);
        titleElement.textContent = title;
        element.appendChild(titleElement);
        this._container.appendChild(element);
        return element;
    }

    private _generateThreePerf(renderer: WebGLRenderer, domElement: HTMLElement): ThreePerf {
        const threePerf = new this._threePerfClass({ domElement, renderer, showGraph: false, overClock: false });
        threePerf.ui.wrapper.style.position = 'relative';
        return threePerf;
    }

    public begin(renderer: WebGLRenderer): void {
        const threePerf = this._threePerfs.get(renderer);
        if (!threePerf) return;
        threePerf.begin();
    }

    public end(renderer: WebGLRenderer): void {
        const threePerf = this._threePerfs.get(renderer);
        if (!threePerf) return;
        threePerf.end();
    }

    public setIsHidden(isHidden: boolean): void {
        this._container.hidden = isHidden;
    }

    private _refreshVisibility(): void {
        for (const [renderer, element] of this._threePerfElements) {
            const frame = renderer.info.render.frame;
            element.hidden = frame === this._threePerfFrames.get(renderer);
            this._threePerfFrames.set(renderer, frame);
        }
    }

    private _clearTimings(): void {
        const lastCpuStarted = performance.getEntriesByName(DebugThreePerfs._CPU_STARTED_MARK).at(-1);
        performance.clearMarks(DebugThreePerfs._CPU_STARTED_MARK);
        performance.clearMarks(DebugThreePerfs._CPU_FINISHED_MARK);
        performance.clearMeasures(DebugThreePerfs._CPU_DURATION_MEASURE);
        if (lastCpuStarted)
            performance.mark(DebugThreePerfs._CPU_STARTED_MARK, { startTime: lastCpuStarted.startTime });
    }

    private readonly _update = (): void => {
        this._refreshVisibility();
        this._clearTimings();
    };
}

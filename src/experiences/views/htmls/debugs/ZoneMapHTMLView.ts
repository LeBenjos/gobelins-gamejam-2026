import { HTMLLayerId } from '@/constants/HTMLLayerId';
import { ViewId } from '@/constants/ViewId';
import { ZoneId } from '@/constants/ZoneId';
import TickerManager from '@/managers/TickerManager';
import { GhostPhase } from '@/constants/GhostPhase';
import { TornadoPhase } from '@/constants/TornadoPhase';
import BoatModel from '@/models/BoatModel';
import GhostsModel from '@/models/GhostsModel';
import TornadoesModel from '@/models/TornadoesModel';
import LevelModel, { type LevelPoint } from '@/models/LevelModel';
import LighthouseModel from '@/models/LighthouseModel';
import ZoneModel from '@/models/ZoneModel';
import ZoneRegistry from '@/registries/ZoneRegistry';
import HTMLViewBase from '@/views/htmls/bases/HTMLViewBase';
import { DomUtils } from '@benjos/cookware';
import markup from './ZoneMapHTMLView.html?raw';
import './ZoneMapHTMLView.scss';

export default class ZoneMapHTMLView extends HTMLViewBase {
    private static readonly _ZONES_SELECTOR: string = '.zone-map-zones';
    private static readonly _OVERLAY_SELECTOR: string = '.zone-map-overlay';
    private static readonly _LEGEND_SELECTOR: string = '.zone-map-legend';
    private static readonly _CONTEXT_TYPE: string = '2d';
    private static readonly _LEGEND_ITEM_TAG_NAME: string = 'li';
    private static readonly _LEGEND_ITEM_CLASS_NAME: string = 'zone-map-legend-item';
    private static readonly _CURRENT_CLASS_NAME: string = 'is-current';
    private static readonly _ZONE_COLOR_PROPERTY: string = '--zone-color';
    private static readonly _RESOLUTION: number = 360;
    private static readonly _CHANNEL_MASK: number = 0xff;
    private static readonly _RED_SHIFT: number = 16;
    private static readonly _GREEN_SHIFT: number = 8;
    private static readonly _PIXEL_STRIDE: number = 4;
    private static readonly _HEX_RADIX: number = 16;
    private static readonly _HEX_COLOR_LENGTH: number = 6;
    private static readonly _ROUTE_STEP: number = 10;
    private static readonly _ROUTE_COLOR: string = 'rgba(255, 255, 255, 0.7)';
    private static readonly _LIGHTHOUSE_COLOR: string = '#ffffff';
    private static readonly _LIGHTHOUSE_RADIUS: number = 3;
    private static readonly _BOAT_COLOR: string = '#ffe040';
    private static readonly _BOAT_LENGTH: number = 7;
    private static readonly _BOAT_BACK_RATIO: number = 0.6;
    private static readonly _GHOST_COLOR: string = '#e8ecf0';
    private static readonly _GHOST_RADIUS: number = 3;
    private static readonly _TORNADO_COLOR: string = '#7fd4ff';
    private static readonly _TORNADO_RADIUS: number = 4;

    private readonly _zonesContext: CanvasRenderingContext2D;
    private readonly _overlayContext: CanvasRenderingContext2D;
    private readonly _legendItems: ReadonlyMap<ZoneId, HTMLElement>;
    private readonly _routePoint: LevelPoint = { x: 0, z: 0 };
    private _isDirty = true;
    private _shownZone: ZoneId | null = null;

    constructor() {
        super(ViewId.HTML_ZONE_MAP, HTMLLayerId.UI_10, DomUtils.CreateElement(markup, HTMLDivElement));
        this._zonesContext = this._generateContext(ZoneMapHTMLView._ZONES_SELECTOR);
        this._overlayContext = this._generateContext(ZoneMapHTMLView._OVERLAY_SELECTOR);
        this._legendItems = this._generateLegendItems();
    }

    private static _ToCssColor(color: number): string {
        return `#${color.toString(ZoneMapHTMLView._HEX_RADIX).padStart(ZoneMapHTMLView._HEX_COLOR_LENGTH, '0')}`;
    }

    private _generateContext(selector: string): CanvasRenderingContext2D {
        const canvas = DomUtils.GetElement(this._htmlElement, selector, HTMLCanvasElement);
        canvas.width = ZoneMapHTMLView._RESOLUTION;
        canvas.height = ZoneMapHTMLView._RESOLUTION;
        const context = canvas.getContext(ZoneMapHTMLView._CONTEXT_TYPE);
        if (!(context instanceof CanvasRenderingContext2D)) {
            throw new Error(`[ZoneMapHTMLView]: no 2D context for '${selector}'`);
        }
        return context;
    }

    private _generateLegendItems(): ReadonlyMap<ZoneId, HTMLElement> {
        const legend = DomUtils.GetElement(this._htmlElement, ZoneMapHTMLView._LEGEND_SELECTOR, HTMLUListElement);
        const items = new Map<ZoneId, HTMLElement>();
        for (const zone of Object.values(ZoneId)) {
            const item = document.createElement(ZoneMapHTMLView._LEGEND_ITEM_TAG_NAME);
            item.className = ZoneMapHTMLView._LEGEND_ITEM_CLASS_NAME;
            item.textContent = zone.toLowerCase();
            item.style.setProperty(
                ZoneMapHTMLView._ZONE_COLOR_PROPERTY,
                ZoneMapHTMLView._ToCssColor(ZoneRegistry.getDebugColor(zone))
            );
            legend.appendChild(item);
            items.set(zone, item);
        }
        return items;
    }

    public override init(): void {
        this.reset();
        super.init();
        this._isDirty = true;
        this._addCallbacks();
        this._update();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
        this._shownZone = null;
        for (const item of this._legendItems.values()) item.classList.remove(ZoneMapHTMLView._CURRENT_CLASS_NAME);
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        TickerManager.add(this._update);
        ZoneModel.onGenerate.add(this._onZonesGenerate);
    }

    private _removeCallbacks(): void {
        TickerManager.remove(this._update);
        ZoneModel.onGenerate.remove(this._onZonesGenerate);
    }

    private readonly _onZonesGenerate = (): void => {
        this._isDirty = true;
    };

    private readonly _update = (): void => {
        if (this._isDirty) this._drawZones();
        this._overlayContext.clearRect(0, 0, ZoneMapHTMLView._RESOLUTION, ZoneMapHTMLView._RESOLUTION);
        this._drawGhosts();
        this._drawTornadoes();
        this._drawBoat();
        this._updateLegend();
    };

    private _toCanvasX(x: number): number {
        return ((x - LighthouseModel.x) / (2 * LevelModel.radius) + 0.5) * ZoneMapHTMLView._RESOLUTION;
    }

    private _toCanvasY(z: number): number {
        return ((z - LighthouseModel.z) / (2 * LevelModel.radius) + 0.5) * ZoneMapHTMLView._RESOLUTION;
    }

    private _drawZones(): void {
        const resolution = ZoneMapHTMLView._RESOLUTION;
        const image = this._zonesContext.createImageData(resolution, resolution);
        const metersPerPixel = (2 * LevelModel.radius) / resolution;
        for (let row = 0; row < resolution; row++) {
            const offsetZ = (row + 0.5) * metersPerPixel - LevelModel.radius;
            for (let column = 0; column < resolution; column++) {
                const offsetX = (column + 0.5) * metersPerPixel - LevelModel.radius;
                if (Math.hypot(offsetX, offsetZ) > LevelModel.radius) continue;
                const zone = ZoneModel.getZoneAt(LighthouseModel.x + offsetX, LighthouseModel.z + offsetZ);
                this._writePixel(image.data, (row * resolution + column) * ZoneMapHTMLView._PIXEL_STRIDE, zone);
            }
        }
        this._zonesContext.putImageData(image, 0, 0);
        this._drawRoute();
        this._drawLighthouse();
        this._isDirty = false;
    }

    private _writePixel(data: Uint8ClampedArray, offset: number, zone: ZoneId): void {
        const color = ZoneRegistry.getDebugColor(zone);
        const mask = ZoneMapHTMLView._CHANNEL_MASK;
        data[offset] = (color >> ZoneMapHTMLView._RED_SHIFT) & mask;
        data[offset + 1] = (color >> ZoneMapHTMLView._GREEN_SHIFT) & mask;
        data[offset + 2] = color & mask;
        data[offset + 3] = mask;
    }

    private _drawRoute(): void {
        const context = this._zonesContext;
        context.strokeStyle = ZoneMapHTMLView._ROUTE_COLOR;
        context.beginPath();
        for (let progress = 0; progress <= LevelModel.radius; progress += ZoneMapHTMLView._ROUTE_STEP) {
            LevelModel.getPathPoint(progress, this._routePoint);
            context.lineTo(this._toCanvasX(this._routePoint.x), this._toCanvasY(this._routePoint.z));
        }
        context.stroke();
    }

    private _drawLighthouse(): void {
        const context = this._zonesContext;
        context.fillStyle = ZoneMapHTMLView._LIGHTHOUSE_COLOR;
        context.beginPath();
        context.arc(
            this._toCanvasX(LighthouseModel.x),
            this._toCanvasY(LighthouseModel.z),
            ZoneMapHTMLView._LIGHTHOUSE_RADIUS,
            0,
            Math.PI * 2
        );
        context.fill();
    }

    private _drawGhosts(): void {
        const context = this._overlayContext;
        context.fillStyle = ZoneMapHTMLView._GHOST_COLOR;
        for (const ghost of GhostsModel.ghosts) {
            if (ghost.phase === GhostPhase.IDLE) continue;
            context.globalAlpha = ghost.presence;
            context.beginPath();
            context.arc(
                this._toCanvasX(ghost.x),
                this._toCanvasY(ghost.z),
                ZoneMapHTMLView._GHOST_RADIUS,
                0,
                Math.PI * 2
            );
            context.fill();
        }
        context.globalAlpha = 1;
    }

    private _drawTornadoes(): void {
        const context = this._overlayContext;
        context.strokeStyle = ZoneMapHTMLView._TORNADO_COLOR;
        for (const tornado of TornadoesModel.tornadoes) {
            if (tornado.phase === TornadoPhase.IDLE) continue;
            context.globalAlpha = tornado.presence;
            context.beginPath();
            context.arc(
                this._toCanvasX(tornado.x),
                this._toCanvasY(tornado.z),
                ZoneMapHTMLView._TORNADO_RADIUS,
                0,
                Math.PI * 2
            );
            context.stroke();
        }
        context.globalAlpha = 1;
    }

    private _drawBoat(): void {
        const context = this._overlayContext;
        const length = ZoneMapHTMLView._BOAT_LENGTH;
        const back = length * ZoneMapHTMLView._BOAT_BACK_RATIO;
        const x = this._toCanvasX(BoatModel.x);
        const y = this._toCanvasY(BoatModel.z);
        const forwardX = Math.sin(BoatModel.heading);
        const forwardY = Math.cos(BoatModel.heading);
        context.fillStyle = ZoneMapHTMLView._BOAT_COLOR;
        context.beginPath();
        context.moveTo(x + forwardX * length, y + forwardY * length);
        context.lineTo(x - forwardX * back + forwardY * back, y - forwardY * back - forwardX * back);
        context.lineTo(x - forwardX * back - forwardY * back, y - forwardY * back + forwardX * back);
        context.closePath();
        context.fill();
    }

    private _updateLegend(): void {
        const zone = ZoneModel.currentZone;
        if (zone === this._shownZone) return;
        if (this._shownZone)
            this._legendItems.get(this._shownZone)?.classList.remove(ZoneMapHTMLView._CURRENT_CLASS_NAME);
        this._legendItems.get(zone)?.classList.add(ZoneMapHTMLView._CURRENT_CLASS_NAME);
        this._shownZone = zone;
    }
}

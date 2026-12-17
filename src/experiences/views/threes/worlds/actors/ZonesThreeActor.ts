import { ZoneId } from '@/constants/ZoneId';
import LighthouseModel from '@/models/LighthouseModel';
import ZoneModel from '@/models/ZoneModel';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { BufferAttribute, BufferGeometry, Color, LineBasicMaterial, LineSegments } from 'three';
import type { FolderApi } from 'tweakpane';

export default class ZonesThreeActor extends ThreeActorBase {
    private static readonly _MAX_VERTEX_COUNT: number = 16384;
    private static readonly _CIRCLE_SEGMENTS: number = 48;
    private static readonly _HEIGHT: number = 0.2;
    private static readonly _RENDER_ORDER: number = 1;
    private static readonly _COLORS: Readonly<Record<ZoneId, number>> = {
        [ZoneId.NEUTRAL]: 0x444444,
        [ZoneId.FOG]: 0xcccccc,
        [ZoneId.TYPHOON]: 0x3fa9f5,
        [ZoneId.GHOSTS]: 0x9b59ff,
        [ZoneId.ROCKS]: 0xc07a3a,
        [ZoneId.KRAKEN]: 0xff3333,
    };

    private readonly _positions: BufferAttribute;
    private readonly _colors: BufferAttribute;
    private readonly _geometry: BufferGeometry;
    private readonly _material: LineBasicMaterial;
    private readonly _lines: LineSegments;
    private readonly _color = new Color();
    private _vertexCount = 0;
    private _isDirty = true;

    constructor() {
        super();
        this._positions = this._generateAttribute();
        this._colors = this._generateAttribute();
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._lines = this._generateLines();
        this.visible = false;
    }

    private _generateAttribute(): BufferAttribute {
        return new BufferAttribute(new Float32Array(ZonesThreeActor._MAX_VERTEX_COUNT * 3), 3);
    }

    private _generateGeometry(): BufferGeometry {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', this._positions);
        geometry.setAttribute('color', this._colors);
        geometry.setDrawRange(0, 0);
        return geometry;
    }

    private _generateMaterial(): LineBasicMaterial {
        return new LineBasicMaterial({ vertexColors: true, depthTest: false, fog: false });
    }

    private _generateLines(): LineSegments {
        const lines = new LineSegments(this._geometry, this._material);
        lines.frustumCulled = false;
        lines.renderOrder = ZonesThreeActor._RENDER_ORDER;
        this.add(lines);
        return lines;
    }

    public override init(): void {
        this.reset();
        super.init();
        this._isDirty = true;
        this._addCallbacks();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        ZoneModel.onGenerate.add(this._onZonesGenerate);
    }

    private _removeCallbacks(): void {
        ZoneModel.onGenerate.remove(this._onZonesGenerate);
    }

    private readonly _onZonesGenerate = (): void => {
        this._isDirty = true;
    };

    private _writeVertex(x: number, z: number): void {
        if (this._vertexCount >= ZonesThreeActor._MAX_VERTEX_COUNT) {
            throw new Error('[ZonesThreeActor]: too many zone outline vertices');
        }
        this._positions.setXYZ(this._vertexCount, x, ZonesThreeActor._HEIGHT, z);
        this._colors.setXYZ(this._vertexCount, this._color.r, this._color.g, this._color.b);
        this._vertexCount++;
    }

    private _writeCircle(x: number, z: number, radius: number, zone: ZoneId): void {
        const segments = ZonesThreeActor._CIRCLE_SEGMENTS;
        this._color.setHex(ZonesThreeActor._COLORS[zone]);
        for (let index = 0; index < segments; index++) {
            const start = (index / segments) * Math.PI * 2;
            const end = ((index + 1) / segments) * Math.PI * 2;
            this._writeVertex(x + Math.sin(start) * radius, z + Math.cos(start) * radius);
            this._writeVertex(x + Math.sin(end) * radius, z + Math.cos(end) * radius);
        }
    }

    private _updateOutlines(): void {
        this._vertexCount = 0;
        if (ZoneModel.forcedZone === null) {
            this._writeCircle(LighthouseModel.x, LighthouseModel.z, ZoneModel.krakenRadius, ZoneId.KRAKEN);
            this._writeCircle(LighthouseModel.x, LighthouseModel.z, ZoneModel.fogRadius, ZoneId.FOG);
        }
        for (let index = 0; index < ZoneModel.patchCount; index++) {
            this._writeCircle(
                ZoneModel.getPatchX(index),
                ZoneModel.getPatchZ(index),
                ZoneModel.getPatchRadius(index),
                ZoneModel.getPatchZone(index)
            );
        }
        this._geometry.setDrawRange(0, this._vertexCount);
        this._positions.needsUpdate = true;
        this._colors.needsUpdate = true;
        this._isDirty = false;
    }

    public override update(dt: number): void {
        super.update(dt);
        if (this.visible && this._isDirty) this._updateOutlines();
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const zonesFolder = folder.addFolder({ title: 'Zones', expanded: false });
        super.setupDebug(zonesFolder);
        zonesFolder.addBinding(this, 'visible');
    }
}

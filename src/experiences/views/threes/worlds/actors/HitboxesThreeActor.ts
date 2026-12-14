import BoatModel from '@/models/BoatModel';
import LampModel from '@/models/LampModel';
import LighthouseModel from '@/models/LighthouseModel';
import RocksModel from '@/models/RocksModel';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, LineBasicMaterial, LineSegments } from 'three';
import type { FolderApi } from 'tweakpane';

export default class HitboxesThreeActor extends ThreeActorBase {
    private static readonly _CIRCLE_SEGMENTS: number = 24;
    private static readonly _LIGHTHOUSE_CIRCLE_COUNT: number = 1;
    private static readonly _LAMP_TARGET_CIRCLE_COUNT: number = 1;
    private static readonly _LAMP_TARGET_RADIUS: number = 0.5;
    private static readonly _LAMP_EDGE_COUNT: number = 2;
    private static readonly _HEIGHT: number = 0.05;
    private static readonly _COLOR: number = 0x00ff88;
    private static readonly _RENDER_ORDER: number = 1;

    private readonly _segmentCosines: Float32Array;
    private readonly _segmentSines: Float32Array;
    private readonly _geometry: BufferGeometry;
    private readonly _positions: BufferAttribute;
    private readonly _material: LineBasicMaterial;
    private readonly _lines: LineSegments;
    private _vertexCount = 0;

    constructor() {
        super();
        this._segmentCosines = this._generateSegmentTrigonometry(Math.cos);
        this._segmentSines = this._generateSegmentTrigonometry(Math.sin);
        this._positions = this._generatePositions();
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._lines = this._generateLines();
        this.visible = false;
    }

    private _generateSegmentTrigonometry(trigonometry: (angle: number) => number): Float32Array {
        const values = new Float32Array(HitboxesThreeActor._CIRCLE_SEGMENTS + 1);
        for (let index = 0; index <= HitboxesThreeActor._CIRCLE_SEGMENTS; index++) {
            values[index] = trigonometry((index / HitboxesThreeActor._CIRCLE_SEGMENTS) * Math.PI * 2);
        }
        return values;
    }

    private _generatePositions(): BufferAttribute {
        const circleCount =
            BoatModel.hitboxCircleCount +
            RocksModel.maxCount +
            HitboxesThreeActor._LIGHTHOUSE_CIRCLE_COUNT +
            HitboxesThreeActor._LAMP_TARGET_CIRCLE_COUNT;
        const vertexCount =
            (circleCount * HitboxesThreeActor._CIRCLE_SEGMENTS + HitboxesThreeActor._LAMP_EDGE_COUNT) * 2;
        const positions = new BufferAttribute(new Float32Array(vertexCount * 3), 3);
        positions.setUsage(DynamicDrawUsage);
        return positions;
    }

    private _generateGeometry(): BufferGeometry {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', this._positions);
        geometry.setDrawRange(0, 0);
        return geometry;
    }

    private _generateMaterial(): LineBasicMaterial {
        return new LineBasicMaterial({ color: HitboxesThreeActor._COLOR, depthTest: false });
    }

    private _generateLines(): LineSegments {
        const lines = new LineSegments(this._geometry, this._material);
        lines.frustumCulled = false;
        lines.renderOrder = HitboxesThreeActor._RENDER_ORDER;
        this.add(lines);
        return lines;
    }

    private _writeVertex(x: number, z: number): void {
        this._positions.setXYZ(this._vertexCount, x, HitboxesThreeActor._HEIGHT, z);
        this._vertexCount++;
    }

    private _writeCircle(x: number, z: number, radius: number): void {
        for (let index = 0; index < HitboxesThreeActor._CIRCLE_SEGMENTS; index++) {
            const startCos = this._segmentCosines[index] ?? 0;
            const startSin = this._segmentSines[index] ?? 0;
            const endCos = this._segmentCosines[index + 1] ?? 0;
            const endSin = this._segmentSines[index + 1] ?? 0;
            this._writeVertex(x + startCos * radius, z + startSin * radius);
            this._writeVertex(x + endCos * radius, z + endSin * radius);
        }
    }

    private _writeLampEdge(angle: number): void {
        this._writeVertex(LampModel.pivotX, LampModel.pivotZ);
        this._writeVertex(
            LampModel.pivotX + Math.sin(angle) * LampModel.range,
            LampModel.pivotZ + Math.cos(angle) * LampModel.range
        );
    }

    private _writeLamp(): void {
        this._writeLampEdge(LampModel.angle - LampModel.coneAngle);
        this._writeLampEdge(LampModel.angle + LampModel.coneAngle);
        this._writeCircle(
            LampModel.pivotX + Math.sin(LampModel.angle) * LampModel.distance,
            LampModel.pivotZ + Math.cos(LampModel.angle) * LampModel.distance,
            HitboxesThreeActor._LAMP_TARGET_RADIUS
        );
    }

    public override update(dt: number): void {
        super.update(dt);
        if (!this.visible) return;
        this._vertexCount = 0;
        for (let index = 0; index < BoatModel.hitboxCircleCount; index++) {
            this._writeCircle(
                BoatModel.getHitboxCircleX(index),
                BoatModel.getHitboxCircleZ(index),
                BoatModel.hitboxRadius
            );
        }
        for (let index = 0; index < RocksModel.count; index++) {
            this._writeCircle(RocksModel.getX(index), RocksModel.getZ(index), RocksModel.getRadius(index));
        }
        this._writeCircle(LighthouseModel.x, LighthouseModel.z, LighthouseModel.hitboxRadius);
        this._writeLamp();
        this._geometry.setDrawRange(0, this._vertexCount);
        this._positions.needsUpdate = true;
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const hitboxesFolder = folder.addFolder({ title: 'Hitboxes', expanded: false });
        super.setupDebug(hitboxesFolder);
        hitboxesFolder.addBinding(this, 'visible');
    }
}

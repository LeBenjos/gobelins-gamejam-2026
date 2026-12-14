import LevelModel, { type LevelPoint } from '@/models/LevelModel';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { BufferAttribute, BufferGeometry, LineBasicMaterial, LineSegments } from 'three';
import type { FolderApi } from 'tweakpane';

export default class RoutesThreeActor extends ThreeActorBase {
    private static readonly _MAX_VERTEX_COUNT: number = 4096;
    private static readonly _SAMPLE_LENGTH: number = 4;
    private static readonly _HEIGHT: number = 0.1;
    private static readonly _COLOR: number = 0xffaa00;
    private static readonly _RENDER_ORDER: number = 1;

    private readonly _geometry: BufferGeometry;
    private readonly _positions: BufferAttribute;
    private readonly _material: LineBasicMaterial;
    private readonly _lines: LineSegments;
    private readonly _segmentStart: LevelPoint = { x: 0, z: 0 };
    private readonly _segmentEnd: LevelPoint = { x: 0, z: 0 };
    private _vertexCount = 0;
    private _isDirty = true;

    constructor() {
        super();
        this._positions = this._generatePositions();
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._lines = this._generateLines();
        this.visible = false;
    }

    private _generatePositions(): BufferAttribute {
        return new BufferAttribute(new Float32Array(RoutesThreeActor._MAX_VERTEX_COUNT * 3), 3);
    }

    private _generateGeometry(): BufferGeometry {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', this._positions);
        geometry.setDrawRange(0, 0);
        return geometry;
    }

    private _generateMaterial(): LineBasicMaterial {
        return new LineBasicMaterial({ color: RoutesThreeActor._COLOR, depthTest: false });
    }

    private _generateLines(): LineSegments {
        const lines = new LineSegments(this._geometry, this._material);
        lines.frustumCulled = false;
        lines.renderOrder = RoutesThreeActor._RENDER_ORDER;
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
        LevelModel.onGenerate.add(this._onLevelGenerate);
    }

    private _removeCallbacks(): void {
        LevelModel.onGenerate.remove(this._onLevelGenerate);
    }

    private readonly _onLevelGenerate = (): void => {
        this._isDirty = true;
    };

    private _writeSegment(start: LevelPoint, end: LevelPoint): void {
        if (this._vertexCount + 2 > RoutesThreeActor._MAX_VERTEX_COUNT) {
            throw new Error('[RoutesThreeActor]: too many route segments');
        }
        this._positions.setXYZ(this._vertexCount++, start.x, RoutesThreeActor._HEIGHT, start.z);
        this._positions.setXYZ(this._vertexCount++, end.x, RoutesThreeActor._HEIGHT, end.z);
        start.x = end.x;
        start.z = end.z;
    }

    private _writePath(): void {
        const sampleLength = RoutesThreeActor._SAMPLE_LENGTH;
        LevelModel.getPathPoint(0, this._segmentStart);
        for (let progress = sampleLength; progress <= LevelModel.radius; progress += sampleLength) {
            LevelModel.getPathPoint(progress, this._segmentEnd);
            this._writeSegment(this._segmentStart, this._segmentEnd);
        }
    }

    private _writeBranch(section: number): void {
        const start = LevelModel.getBranchStart(section);
        const end = LevelModel.getBranchEnd(section);
        LevelModel.getBranchAxisPoint(section, start, this._segmentStart);
        for (let progress = start; progress < end; progress += RoutesThreeActor._SAMPLE_LENGTH) {
            LevelModel.getBranchAxisPoint(
                section,
                Math.min(end, progress + RoutesThreeActor._SAMPLE_LENGTH),
                this._segmentEnd
            );
            this._writeSegment(this._segmentStart, this._segmentEnd);
        }
    }

    private _writeDeadEnd(section: number): void {
        const start = LevelModel.getDeadEndStart(section);
        const end = LevelModel.getDeadEndEnd(section);
        LevelModel.getDeadEndAxisPoint(section, start, this._segmentStart);
        for (let progress = start; progress < end; progress += RoutesThreeActor._SAMPLE_LENGTH) {
            LevelModel.getDeadEndAxisPoint(
                section,
                Math.min(end, progress + RoutesThreeActor._SAMPLE_LENGTH),
                this._segmentEnd
            );
            this._writeSegment(this._segmentStart, this._segmentEnd);
        }
        LevelModel.getExitStart(section, this._segmentStart);
        LevelModel.getExitEnd(section, this._segmentEnd);
        this._writeSegment(this._segmentStart, this._segmentEnd);
    }

    private _updateRoutes(): void {
        this._vertexCount = 0;
        this._writePath();
        for (let section = 0; section < LevelModel.sectionCount; section++) {
            if (LevelModel.hasBranch(section)) this._writeBranch(section);
            if (LevelModel.hasDeadEnd(section)) this._writeDeadEnd(section);
        }
        this._geometry.setDrawRange(0, this._vertexCount);
        this._positions.needsUpdate = true;
        this._isDirty = false;
    }

    public override update(dt: number): void {
        super.update(dt);
        if (this.visible && this._isDirty) this._updateRoutes();
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const routesFolder = folder.addFolder({ title: 'Routes', expanded: false });
        super.setupDebug(routesFolder);
        routesFolder.addBinding(this, 'visible');
    }
}

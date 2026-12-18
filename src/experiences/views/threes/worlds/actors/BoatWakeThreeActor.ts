import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import BoatModel from '@/models/BoatModel';
import type FoamThreeShader from '@/shaders/threes/FoamThreeShader';
import type Waves from '@/tools/Waves';
import ThreeActorBase from '@/views/threes/bases/actors/ThreeActorBase';
import { AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, MathUtils, Mesh } from 'three';
import { abs, attribute, float, max, positionLocal, sin, smoothstep, step, uniform, vec2 } from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, type UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface BoatWakeParams {
    spacing: number;
    bowOffset: number;
    bowLead: number;
    bowHalfWidth: number;
    bowFoamLength: number;
    spreadAngle: number;
    maxHalfWidth: number;
    armThickness: number;
    armGrowth: number;
    washHalfWidth: number;
    washGrowth: number;
    rippleReach: number;
    fullSpeed: number;
}

interface WakeRow {
    lineHalfWidth: number;
    armThickness: number;
    washHalfWidth: number;
    rippleReach: number;
    halfWidth: number;
    distance: number;
    age: number;
}

export default class BoatWakeThreeActor extends ThreeActorBase {
    private static readonly _SAMPLE_COUNT: number = 48;
    private static readonly _LIVE_ROW_COUNT: number = 2;
    private static readonly _ROW_COUNT: number = BoatWakeThreeActor._SAMPLE_COUNT + BoatWakeThreeActor._LIVE_ROW_COUNT;
    private static readonly _COLUMN_SIDES: readonly number[] = [-1, -0.5, 0, 0.5, 1];
    private static readonly _VERTEX_COUNT: number =
        BoatWakeThreeActor._ROW_COUNT * BoatWakeThreeActor._COLUMN_SIDES.length;
    private static readonly _MIN_RIPPLE_REACH: number = 0.01;
    private static readonly _DEFAULT_WASH_INNER_RATIO: number = 0.3;
    private static readonly _DEFAULT_WASH_RAMP: number = 0.8;
    private static readonly _DEFAULT_LIFETIME: number = 5;
    private static readonly _DEFAULT_WASH_LIFETIME: number = 4.5;
    private static readonly _DEFAULT_WASH_HOLD: number = 1;
    private static readonly _DEFAULT_CHURN_TILES_PER_METER: number = 0.9;
    private static readonly _DEFAULT_CHURN_SPEED: number = 0.35;
    private static readonly _CHURN_DETAIL_SCALE: number = 1.7;
    private static readonly _DEFAULT_GLOW: number = 0.08;
    private static readonly _DEFAULT_STERN_DISTANCE: number = 2.6;
    private static readonly _DEFAULT_RIPPLE_SPACING: number = 0.4;
    private static readonly _DEFAULT_RIPPLE_SPEED: number = 1.5;
    private static readonly _DEFAULT_RIPPLE_SHARPNESS: number = 0.15;
    private static readonly _DEFAULT_PARAMS: BoatWakeParams = {
        spacing: 1,
        bowOffset: 1.3,
        bowLead: 0.6,
        bowHalfWidth: 0.45,
        bowFoamLength: 3.5,
        spreadAngle: 20,
        maxHalfWidth: 4,
        armThickness: 0.25,
        armGrowth: 0.35,
        washHalfWidth: 0.55,
        washGrowth: 0.3,
        rippleReach: 1.2,
        fullSpeed: 3.5,
    };

    private readonly _waves: Waves;
    private readonly _foam: FoamThreeShader;
    private readonly _params: BoatWakeParams = { ...BoatWakeThreeActor._DEFAULT_PARAMS };
    private readonly _lifetime: UniformNode<'float', number> = uniform(BoatWakeThreeActor._DEFAULT_LIFETIME);
    private readonly _washLifetime: UniformNode<'float', number> = uniform(BoatWakeThreeActor._DEFAULT_WASH_LIFETIME);
    private readonly _sternDistance: UniformNode<'float', number> = uniform(BoatWakeThreeActor._DEFAULT_STERN_DISTANCE);
    private readonly _rippleSpacing: UniformNode<'float', number> = uniform(BoatWakeThreeActor._DEFAULT_RIPPLE_SPACING);
    private readonly _rippleSpeed: UniformNode<'float', number> = uniform(BoatWakeThreeActor._DEFAULT_RIPPLE_SPEED);
    private readonly _rippleSharpness: UniformNode<'float', number> = uniform(
        BoatWakeThreeActor._DEFAULT_RIPPLE_SHARPNESS
    );
    private readonly _washInnerRatio: UniformNode<'float', number> = uniform(
        BoatWakeThreeActor._DEFAULT_WASH_INNER_RATIO
    );
    private readonly _washRamp: UniformNode<'float', number> = uniform(BoatWakeThreeActor._DEFAULT_WASH_RAMP);
    private readonly _washHold: UniformNode<'float', number> = uniform(BoatWakeThreeActor._DEFAULT_WASH_HOLD);
    private readonly _churnTilesPerMeter: UniformNode<'float', number> = uniform(
        BoatWakeThreeActor._DEFAULT_CHURN_TILES_PER_METER
    );
    private readonly _churnSpeed: UniformNode<'float', number> = uniform(BoatWakeThreeActor._DEFAULT_CHURN_SPEED);
    private readonly _glow: UniformNode<'float', number> = uniform(BoatWakeThreeActor._DEFAULT_GLOW);
    private readonly _sampleXs = new Float32Array(BoatWakeThreeActor._SAMPLE_COUNT);
    private readonly _sampleZs = new Float32Array(BoatWakeThreeActor._SAMPLE_COUNT);
    private readonly _sampleTimes = new Float32Array(BoatWakeThreeActor._SAMPLE_COUNT);
    private readonly _sampleStrengths = new Float32Array(BoatWakeThreeActor._SAMPLE_COUNT);
    private readonly _rowXs = new Float32Array(BoatWakeThreeActor._ROW_COUNT);
    private readonly _rowZs = new Float32Array(BoatWakeThreeActor._ROW_COUNT);
    private readonly _rowAges = new Float32Array(BoatWakeThreeActor._ROW_COUNT);
    private readonly _rowStrengths = new Float32Array(BoatWakeThreeActor._ROW_COUNT);
    private readonly _row: WakeRow = {
        lineHalfWidth: 0,
        armThickness: 0,
        washHalfWidth: 0,
        rippleReach: 0,
        halfWidth: 0,
        distance: 0,
        age: 0,
    };
    private readonly _positions: BufferAttribute;
    private readonly _shapes: BufferAttribute;
    private readonly _trails: BufferAttribute;
    private readonly _geometry: BufferGeometry;
    private readonly _material: MeshBasicNodeMaterial;
    private readonly _mesh: Mesh;
    private _newest = 0;
    private _sampleCount = 0;
    private _time = 0;

    constructor(waves: Waves, foam: FoamThreeShader) {
        super();
        this._waves = waves;
        this._foam = foam;
        this._positions = BoatWakeThreeActor._CreateDynamicAttribute(3);
        this._shapes = BoatWakeThreeActor._CreateDynamicAttribute(4);
        this._trails = BoatWakeThreeActor._CreateDynamicAttribute(4);
        this._geometry = this._generateGeometry();
        this._material = this._generateMaterial();
        this._mesh = this._generateMesh();
    }

    private static _CreateDynamicAttribute(itemSize: number): BufferAttribute {
        const bufferAttribute = new BufferAttribute(
            new Float32Array(BoatWakeThreeActor._VERTEX_COUNT * itemSize),
            itemSize
        );
        bufferAttribute.setUsage(DynamicDrawUsage);
        return bufferAttribute;
    }

    private static _CreateIndices(): number[] {
        const columnCount = BoatWakeThreeActor._COLUMN_SIDES.length;
        const indices: number[] = [];
        for (let row = 0; row < BoatWakeThreeActor._ROW_COUNT - 1; row++) {
            for (let column = 0; column < columnCount - 1; column++) {
                const current = row * columnCount + column;
                const next = current + columnCount;
                indices.push(current, current + 1, next, current + 1, next + 1, next);
            }
        }
        return indices;
    }

    private _generateGeometry(): BufferGeometry {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', this._positions);
        geometry.setAttribute('wakeShape', this._shapes);
        geometry.setAttribute('wakeTrail', this._trails);
        geometry.setIndex(BoatWakeThreeActor._CreateIndices());
        return geometry;
    }

    private _generateMaterial(): MeshBasicNodeMaterial {
        const material = new MeshBasicNodeMaterial({
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            fog: false,
        });
        material.positionNode = this._foam.getPositionNode();
        material.colorNode = this._foam.getColorNode(this._glow);
        material.opacityNode = this._foam.getOpacityNode(this._generateMaskNode());
        return material;
    }

    private _generateMaskNode(): Node<'float'> {
        const shape = attribute<'vec4'>('wakeShape', 'vec4');
        const trail = attribute<'vec4'>('wakeTrail', 'vec4');
        const lateral = abs(shape.x);
        const outside = lateral.sub(shape.y);
        const arm = float(1).sub(smoothstep(0, shape.z, abs(outside)));
        const wash = this._generateWashNode(lateral, shape.w, trail.x, trail.y);
        const mask = max(max(arm, wash), this._generateRippleNode(outside, trail.w));
        const fade = float(1).sub(trail.y.div(this._lifetime).clamp(0, 1)).sqrt();
        return mask.mul(trail.z).mul(fade);
    }

    private _generateRippleNode(outside: Node<'float'>, reach: Node<'float'>): Node<'float'> {
        const phase = outside.div(this._rippleSpacing).sub(this._waves.timeNode.mul(this._rippleSpeed));
        const wave = sin(phase.mul(Math.PI * 2))
            .mul(0.5)
            .add(0.5);
        const crest = smoothstep(float(1).sub(this._rippleSharpness), 1, wave);
        const fade = float(1).sub(smoothstep(0, reach.max(BoatWakeThreeActor._MIN_RIPPLE_REACH), outside));
        return crest.mul(fade).mul(step(0, outside));
    }

    private _generateWashNode(
        lateral: Node<'float'>,
        halfWidth: Node<'float'>,
        distance: Node<'float'>,
        age: Node<'float'>
    ): Node<'float'> {
        const across = float(1).sub(smoothstep(halfWidth.mul(this._washInnerRatio), halfWidth, lateral));
        const behindStern = smoothstep(this._sternDistance, this._sternDistance.add(this._washRamp), distance);
        const fade = float(1).sub(smoothstep(this._washHold, this._washLifetime, age));
        return across.mul(behindStern).mul(fade).mul(this._generateChurnNode());
    }

    private _generateChurnNode(): Node<'float'> {
        const coordinates = positionLocal.xz.mul(this._churnTilesPerMeter);
        const flow = this._waves.timeNode.mul(this._churnSpeed);
        const coarse = this._foam.getNoiseNode(coordinates.add(vec2(flow, 0)));
        const fine = this._foam.getNoiseNode(
            coordinates.mul(BoatWakeThreeActor._CHURN_DETAIL_SCALE).sub(vec2(0, flow))
        );
        return coarse.add(fine);
    }

    private _generateMesh(): Mesh {
        const mesh = new Mesh(this._geometry, this._material);
        mesh.frustumCulled = false;
        this.add(mesh);
        return mesh;
    }

    public override init(): void {
        this.reset();
        super.init();
        this._addCallbacks();
    }

    public override reset(): void {
        super.reset();
        this._removeCallbacks();
        this._clear();
    }

    private _addCallbacks(): void {
        this._removeCallbacks();
        BoatModel.onReset.add(this._onBoatReset);
    }

    private _removeCallbacks(): void {
        BoatModel.onReset.remove(this._onBoatReset);
    }

    private readonly _onBoatReset = (): void => {
        this._clear();
    };

    private _clear(): void {
        this._sampleCount = 0;
    }

    private _record(bowX: number, bowZ: number, strength: number): void {
        const { spacing } = this._params;
        const lastX = this._sampleXs[this._newest] ?? bowX;
        const lastZ = this._sampleZs[this._newest] ?? bowZ;
        const isFarEnough = (bowX - lastX) ** 2 + (bowZ - lastZ) ** 2 >= spacing * spacing;
        if (this._sampleCount > 0 && !isFarEnough) return;
        this._newest = (this._newest + 1) % BoatWakeThreeActor._SAMPLE_COUNT;
        this._sampleXs[this._newest] = bowX;
        this._sampleZs[this._newest] = bowZ;
        this._sampleTimes[this._newest] = this._time;
        this._sampleStrengths[this._newest] = strength;
        this._sampleCount = Math.min(this._sampleCount + 1, BoatWakeThreeActor._SAMPLE_COUNT);
    }

    private _dropExpired(): void {
        while (this._sampleCount > 0) {
            const oldest = this._getSampleIndex(this._sampleCount - 1);
            if (this._time - (this._sampleTimes[oldest] ?? 0) <= this._lifetime.value) return;
            this._sampleCount--;
        }
    }

    private _getSampleIndex(order: number): number {
        const count = BoatWakeThreeActor._SAMPLE_COUNT;
        return (this._newest - order + count) % count;
    }

    private _setRow(row: number, x: number, z: number, age: number, strength: number): void {
        this._rowXs[row] = x;
        this._rowZs[row] = z;
        this._rowAges[row] = age;
        this._rowStrengths[row] = strength;
    }

    private _fillRows(bowX: number, bowZ: number, strength: number): number {
        const { bowLead } = this._params;
        const forwardX = Math.sin(BoatModel.heading);
        const forwardZ = Math.cos(BoatModel.heading);
        this._setRow(0, bowX + forwardX * bowLead, bowZ + forwardZ * bowLead, 0, 0);
        this._setRow(1, bowX, bowZ, 0, strength);
        for (let order = 0; order < this._sampleCount; order++) {
            const index = this._getSampleIndex(order);
            this._setRow(
                order + BoatWakeThreeActor._LIVE_ROW_COUNT,
                this._sampleXs[index] ?? bowX,
                this._sampleZs[index] ?? bowZ,
                this._time - (this._sampleTimes[index] ?? 0),
                this._sampleStrengths[index] ?? 0
            );
        }
        return this._sampleCount + BoatWakeThreeActor._LIVE_ROW_COUNT;
    }

    private _writeVertices(rowCount: number): void {
        const lastRow = rowCount - 1;
        this._row.distance = -this._params.bowLead;
        for (let row = 0; row < BoatWakeThreeActor._ROW_COUNT; row++) {
            const source = Math.min(row, lastRow);
            if (row > 0 && row <= lastRow) this._row.distance += this._getRowGap(row - 1, row);
            this._row.age = row <= lastRow ? (this._rowAges[source] ?? 0) : this._lifetime.value * 2;
            this._shapeRow();
            this._writeRow(row, source, lastRow);
        }
        this._positions.needsUpdate = true;
        this._shapes.needsUpdate = true;
        this._trails.needsUpdate = true;
    }

    private _getRowGap(from: number, to: number): number {
        return Math.hypot(
            (this._rowXs[to] ?? 0) - (this._rowXs[from] ?? 0),
            (this._rowZs[to] ?? 0) - (this._rowZs[from] ?? 0)
        );
    }

    private _shapeRow(): void {
        const { bowLead, bowHalfWidth, bowFoamLength, spreadAngle, maxHalfWidth } = this._params;
        const { armThickness, armGrowth, washHalfWidth, washGrowth, rippleReach } = this._params;
        const { distance, age } = this._row;
        const spread = Math.tan(spreadAngle * MathUtils.DEG2RAD);
        const tip = MathUtils.clamp((distance + bowLead) / Math.max(bowLead, Number.EPSILON), 0, 1);
        const bowness = 1 - MathUtils.smoothstep(distance, 0, bowFoamLength);
        this._row.lineHalfWidth = Math.min(bowHalfWidth * tip + spread * Math.max(distance, 0), maxHalfWidth);
        this._row.armThickness = armThickness * (1 + armGrowth * age);
        this._row.washHalfWidth = washHalfWidth + washGrowth * age;
        this._row.rippleReach = rippleReach * bowness;
        this._row.halfWidth = Math.max(
            this._row.lineHalfWidth + Math.max(this._row.armThickness, this._row.rippleReach),
            this._row.washHalfWidth
        );
    }

    private _writeRow(row: number, source: number, lastRow: number): void {
        const before = Math.max(source - 1, 0);
        const after = Math.min(source + 1, lastRow);
        const tangentX = (this._rowXs[before] ?? 0) - (this._rowXs[after] ?? 0);
        const tangentZ = (this._rowZs[before] ?? 0) - (this._rowZs[after] ?? 0);
        const tangentLength = Math.hypot(tangentX, tangentZ) || 1;
        const sideX = tangentZ / tangentLength;
        const sideZ = -tangentX / tangentLength;
        const x = this._rowXs[source] ?? 0;
        const z = this._rowZs[source] ?? 0;
        const strength = this._rowStrengths[source] ?? 0;
        const { lineHalfWidth, armThickness, washHalfWidth, rippleReach, halfWidth, distance, age } = this._row;
        const columnCount = BoatWakeThreeActor._COLUMN_SIDES.length;
        for (let column = 0; column < columnCount; column++) {
            const vertex = row * columnCount + column;
            const lateral = (BoatWakeThreeActor._COLUMN_SIDES[column] ?? 0) * halfWidth;
            this._positions.setXYZ(vertex, x + sideX * lateral, 0, z + sideZ * lateral);
            this._shapes.setXYZW(vertex, lateral, lineHalfWidth, armThickness, washHalfWidth);
            this._trails.setXYZW(vertex, distance, age, strength, rippleReach);
        }
    }

    public override update(dt: number): void {
        super.update(dt);
        this._time += dt;
        const { bowOffset, fullSpeed } = this._params;
        const bowX = BoatModel.x + Math.sin(BoatModel.heading) * bowOffset;
        const bowZ = BoatModel.z + Math.cos(BoatModel.heading) * bowOffset;
        const strength = MathUtils.clamp(BoatModel.speed / fullSpeed, 0, 1);
        this._record(bowX, bowZ, strength);
        this._dropExpired();
        this._writeVertices(this._fillRows(bowX, bowZ, strength));
    }

    public override dispose(): void {
        this._geometry.dispose();
        this._material.dispose();
        super.dispose();
    }

    public override setupDebug(folder: FolderApi): void {
        const wakeFolder = folder.addFolder({ title: 'Boat Wake', expanded: false });
        super.setupDebug(wakeFolder);
        wakeFolder.addBinding(this._mesh, 'visible');
        this._setupWakeDebug(DebugManager.getSectionFolder(DebugSectionId.SEA, 'Wake'));
    }

    private _setupWakeDebug(folder: FolderApi): void {
        folder.addBinding(this._lifetime, 'value', { label: 'lifetime', min: 0.5, max: 20, step: 0.1 });
        folder.addBinding(this._washLifetime, 'value', { label: 'washLifetime', min: 0.5, max: 20, step: 0.1 });
        folder.addBinding(this._glow, 'value', { label: 'glow', min: 0, max: 0.5, step: 0.005 });
        folder.addBinding(this._params, 'spreadAngle', { min: 0, max: 60, step: 0.5 });
        folder.addBinding(this._params, 'maxHalfWidth', { min: 0.5, max: 10, step: 0.1 });
        folder.addBinding(this._params, 'armThickness', { min: 0.02, max: 1, step: 0.01 });
        folder.addBinding(this._params, 'washHalfWidth', { min: 0, max: 2, step: 0.01 });
        const detailsFolder = folder.addFolder({ title: 'Wake details', expanded: false });
        detailsFolder.addBinding(this._sternDistance, 'value', { label: 'sternDistance', min: 0, max: 5, step: 0.05 });
        detailsFolder.addBinding(this._rippleSpacing, 'value', {
            label: 'rippleSpacing',
            min: 0.05,
            max: 2,
            step: 0.01,
        });
        detailsFolder.addBinding(this._rippleSpeed, 'value', { label: 'rippleSpeed', min: 0, max: 5, step: 0.05 });
        detailsFolder.addBinding(this._rippleSharpness, 'value', {
            label: 'rippleSharpness',
            min: 0.01,
            max: 1,
            step: 0.01,
        });
        detailsFolder.addBinding(this._washInnerRatio, 'value', {
            label: 'washInnerRatio',
            min: 0,
            max: 0.99,
            step: 0.01,
        });
        detailsFolder.addBinding(this._washRamp, 'value', { label: 'washRamp', min: 0.05, max: 4, step: 0.05 });
        detailsFolder.addBinding(this._washHold, 'value', { label: 'washHold', min: 0, max: 5, step: 0.1 });
        detailsFolder.addBinding(this._churnTilesPerMeter, 'value', {
            label: 'churnTilesPerMeter',
            min: 0.05,
            max: 4,
            step: 0.05,
        });
        detailsFolder.addBinding(this._churnSpeed, 'value', { label: 'churnSpeed', min: 0, max: 3, step: 0.05 });
        detailsFolder.addBinding(this._params, 'spacing', { min: 0.1, max: 2, step: 0.05 });
        detailsFolder.addBinding(this._params, 'bowOffset', { min: 0, max: 3, step: 0.05 });
        detailsFolder.addBinding(this._params, 'bowLead', { min: 0, max: 2, step: 0.05 });
        detailsFolder.addBinding(this._params, 'bowHalfWidth', { min: 0, max: 2, step: 0.05 });
        detailsFolder.addBinding(this._params, 'bowFoamLength', { min: 0, max: 6, step: 0.1 });
        detailsFolder.addBinding(this._params, 'armGrowth', { min: 0, max: 2, step: 0.01 });
        detailsFolder.addBinding(this._params, 'washGrowth', { min: 0, max: 1, step: 0.01 });
        detailsFolder.addBinding(this._params, 'rippleReach', { min: 0, max: 4, step: 0.05 });
        detailsFolder.addBinding(this._params, 'fullSpeed', { min: 0.5, max: 20, step: 0.1 });
    }
}

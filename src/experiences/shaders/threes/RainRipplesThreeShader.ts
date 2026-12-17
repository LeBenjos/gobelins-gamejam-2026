import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import StormModel from '@/models/StormModel';
import { abs, cos, float, floor, fract, hash, min, mod, smoothstep, step, uniform, vec2 } from 'three/tsl';
import type { Node, UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface RippleLayer {
    cellSize: number;
    period: number;
}

export interface RippleLayerUniforms {
    cellSize: UniformNode<'float', number>;
    period: UniformNode<'float', number>;
    index: number;
}

export interface RainFootprint {
    center: Node<'vec2'>;
    halfSize: Node<'vec2'>;
    edgeFade: Node<'float'>;
}

export interface RippleEvent {
    center: Node<'vec2'>;
    isActive: Node<'float'>;
    seed: Node<'float'>;
}

export default class RainRipplesThreeShader {
    private static readonly _KEY_CELLS: number = 64;
    private static readonly _KEYS: number = RainRipplesThreeShader._KEY_CELLS ** 2;
    private static readonly _CYCLES: number = 1024;
    private static readonly _LAYER_SEEDS: number = RainRipplesThreeShader._KEYS * RainRipplesThreeShader._CYCLES;
    private static readonly _PHASE_SEED: number = RainRipplesThreeShader._LAYER_SEEDS * 2;
    private static readonly _SEED_RANGE: number = 2 ** 24;
    private static readonly _DEFAULT_LAYERS: readonly RippleLayer[] = [
        { cellSize: 1.2, period: 0.6 },
        { cellSize: 0.9, period: 0.45 },
    ];
    private static readonly _DEFAULT_RING_SPAN: number = 1.5;
    private static readonly _DEFAULT_BIRTH_AGE: number = 0.15;
    private static readonly _DEFAULT_RADIUS_RATIO: number = 0.3;
    private static readonly _DEFAULT_RING_WIDTH: number = 0.045;
    private static readonly _DEFAULT_GLOW: number = 1;
    private static readonly _DEFAULT_FADE_START: number = 20;
    private static readonly _DEFAULT_FADE_END: number = 45;

    private readonly _time: Node<'float'>;
    private readonly _footprint: RainFootprint;
    private readonly _amount: UniformNode<'float', number> = uniform(0);
    private readonly _radiusRatio: UniformNode<'float', number> = uniform(RainRipplesThreeShader._DEFAULT_RADIUS_RATIO);
    private readonly _ringWidth: UniformNode<'float', number> = uniform(RainRipplesThreeShader._DEFAULT_RING_WIDTH);
    private readonly _glow: UniformNode<'float', number> = uniform(RainRipplesThreeShader._DEFAULT_GLOW);
    private readonly _fadeStart: UniformNode<'float', number> = uniform(RainRipplesThreeShader._DEFAULT_FADE_START);
    private readonly _fadeEnd: UniformNode<'float', number> = uniform(RainRipplesThreeShader._DEFAULT_FADE_END);
    private readonly _ringSpan: UniformNode<'float', number> = uniform(RainRipplesThreeShader._DEFAULT_RING_SPAN);
    private readonly _birthAge: UniformNode<'float', number> = uniform(RainRipplesThreeShader._DEFAULT_BIRTH_AGE);
    private readonly _layers: readonly RippleLayerUniforms[] = RainRipplesThreeShader._DEFAULT_LAYERS.map(
        (layer, index) => ({ cellSize: uniform(layer.cellSize), period: uniform(layer.period), index })
    );

    constructor(time: Node<'float'>, footprint: RainFootprint) {
        this._time = time;
        this._footprint = footprint;
    }

    private _getKeyNode(cell: Node<'vec2'>): Node<'float'> {
        const keyCells = RainRipplesThreeShader._KEY_CELLS;
        return mod(cell.x, keyCells).add(mod(cell.y, keyCells).mul(keyCells));
    }

    private _getMaxRadiusNode(layer: RippleLayerUniforms): Node<'float'> {
        return this._radiusRatio.mul(layer.cellSize);
    }

    private _getSpanNode(): Node<'float'> {
        return this._ringWidth.mul(this._ringSpan);
    }

    public getCycleNode(layer: RippleLayerUniforms, cell: Node<'vec2'>): Node<'float'> {
        const seed = RainRipplesThreeShader._PHASE_SEED + layer.index * RainRipplesThreeShader._KEYS;
        const phase = hash(this._getKeyNode(cell).add(seed));
        return this._time.div(layer.period).add(phase);
    }

    public getEvent(layer: RippleLayerUniforms, cell: Node<'vec2'>, cycle: Node<'float'>): RippleEvent {
        const seed = this._getKeyNode(cell)
            .add(mod(cycle, RainRipplesThreeShader._CYCLES).mul(RainRipplesThreeShader._KEYS))
            .add(layer.index * RainRipplesThreeShader._LAYER_SEEDS);
        const chance = hash(seed);
        const jitterX = hash(chance.mul(RainRipplesThreeShader._SEED_RANGE));
        const jitterY = hash(jitterX.mul(RainRipplesThreeShader._SEED_RANGE));
        const room = layer.cellSize.sub(this._getMaxRadiusNode(layer).add(this._getSpanNode()).mul(2)).max(0);
        const offset = vec2(jitterX, jitterY).sub(0.5).mul(room);
        return { center: cell.add(0.5).mul(layer.cellSize).add(offset), isActive: step(chance, this._amount), seed };
    }

    public getFootprintNode(position: Node<'vec2'>): Node<'float'> {
        const { center, halfSize, edgeFade } = this._footprint;
        const inside = halfSize.sub(abs(position.sub(center)));
        return smoothstep(0, edgeFade, min(inside.x, inside.y));
    }

    private _getLayerNode(position: Node<'vec2'>, layer: RippleLayerUniforms): Node<'float'> {
        const cell = floor(position.div(layer.cellSize));
        const cycle = this.getCycleNode(layer, cell);
        const age = fract(cycle);
        const event = this.getEvent(layer, cell, floor(cycle));
        const span = this._getSpanNode();
        const offset = position
            .sub(event.center)
            .length()
            .sub(age.mul(this._getMaxRadiusNode(layer)));
        const band = float(1).sub(smoothstep(0, span, offset.abs()));
        const fade = smoothstep(0, this._birthAge, age).mul(float(1).sub(age).pow(2)).mul(event.isActive);
        return cos(offset.mul(Math.PI * 2).div(this._ringWidth))
            .max(0)
            .mul(band)
            .mul(fade);
    }

    public getRingNode(position: Node<'vec2'>, cameraDistance: Node<'float'>): Node<'float'> {
        let ring: Node<'float'> = float(0);
        for (const layer of this._layers) ring = ring.add(this._getLayerNode(position, layer));
        const fade = float(1).sub(smoothstep(this._fadeStart, this._fadeEnd, cameraDistance));
        return ring.mul(this._glow).mul(fade).mul(this.getFootprintNode(position));
    }

    public update(): void {
        this._amount.value = StormModel.rain;
    }

    public setupDebug(folder: FolderApi): void {
        folder.addBinding(this._amount, 'value', { label: 'rippleAmount', readonly: true });
        const rainFolder = DebugManager.getSectionFolder(DebugSectionId.SEA, 'Rain');
        const ripplesFolder = rainFolder.addFolder({ title: 'Ripples on the water', expanded: false });
        ripplesFolder.addBinding(this._glow, 'value', { label: 'glow', min: 0, max: 3, step: 0.05 });
        const detailsFolder = ripplesFolder.addFolder({ title: 'Details', expanded: false });
        detailsFolder.addBinding(this._radiusRatio, 'value', {
            label: 'radiusRatio',
            min: 0.05,
            max: 0.45,
            step: 0.01,
        });
        detailsFolder.addBinding(this._ringWidth, 'value', { label: 'ringWidth', min: 0.005, max: 0.2, step: 0.005 });
        detailsFolder.addBinding(this._fadeStart, 'value', { label: 'fadeStart', min: 0, max: 60, step: 1 });
        detailsFolder.addBinding(this._fadeEnd, 'value', { label: 'fadeEnd', min: 0, max: 90, step: 1 });
        detailsFolder.addBinding(this._ringSpan, 'value', { label: 'ringSpan', min: 0.5, max: 4, step: 0.05 });
        detailsFolder.addBinding(this._birthAge, 'value', { label: 'birthAge', min: 0.01, max: 0.5, step: 0.01 });
        this._layers.forEach((layer, index) => {
            detailsFolder.addBinding(layer.cellSize, 'value', {
                label: `layer${index + 1}CellSize`,
                min: 0.3,
                max: 3,
                step: 0.05,
            });
            detailsFolder.addBinding(layer.period, 'value', {
                label: `layer${index + 1}Period`,
                min: 0.1,
                max: 2,
                step: 0.01,
            });
        });
    }

    public get layers(): readonly RippleLayerUniforms[] {
        return this._layers;
    }
}

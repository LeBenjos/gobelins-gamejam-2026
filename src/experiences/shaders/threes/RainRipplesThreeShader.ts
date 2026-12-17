import { DebugSectionId } from '@/constants/DebugSectionId';
import DebugManager from '@/managers/DebugManager';
import StormModel from '@/models/StormModel';
import { cos, float, floor, fract, hash, mod, smoothstep, step, uniform, vec2 } from 'three/tsl';
import type { Node, UniformNode } from 'three/webgpu';
import type { FolderApi } from 'tweakpane';

interface RippleLayer {
    cellSize: number;
    period: number;
}

interface RippleLayerUniforms {
    cellSize: UniformNode<'float', number>;
    period: UniformNode<'float', number>;
    index: number;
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

    constructor(time: Node<'float'>) {
        this._time = time;
    }

    private _getLayerNode(position: Node<'vec2'>, layer: RippleLayerUniforms): Node<'float'> {
        const scaled = position.div(layer.cellSize);
        const cell = floor(scaled);
        const local = fract(scaled).sub(0.5).mul(layer.cellSize);
        const keyCells = RainRipplesThreeShader._KEY_CELLS;
        const key = mod(cell.x, keyCells).add(mod(cell.y, keyCells).mul(keyCells));
        const phase = hash(key.add(RainRipplesThreeShader._PHASE_SEED + layer.index * RainRipplesThreeShader._KEYS));
        const cycle = this._time.div(layer.period).add(phase);
        const age = fract(cycle);
        const event = key
            .add(mod(floor(cycle), RainRipplesThreeShader._CYCLES).mul(RainRipplesThreeShader._KEYS))
            .add(layer.index * RainRipplesThreeShader._LAYER_SEEDS);
        const chance = hash(event);
        const jitterX = hash(chance.mul(RainRipplesThreeShader._SEED_RANGE));
        const jitterY = hash(jitterX.mul(RainRipplesThreeShader._SEED_RANGE));
        const maxRadius = this._radiusRatio.mul(layer.cellSize);
        const span = this._ringWidth.mul(this._ringSpan);
        const room = layer.cellSize.sub(maxRadius.add(span).mul(2)).max(0);
        const distance = local.sub(vec2(jitterX, jitterY).sub(0.5).mul(room)).length();
        const offset = distance.sub(age.mul(maxRadius));
        const band = float(1).sub(smoothstep(0, span, offset.abs()));
        const fade = smoothstep(0, this._birthAge, age).mul(float(1).sub(age).pow(2)).mul(step(chance, this._amount));
        return cos(offset.mul(Math.PI * 2).div(this._ringWidth))
            .max(0)
            .mul(band)
            .mul(fade);
    }

    public getRingNode(position: Node<'vec2'>, cameraDistance: Node<'float'>): Node<'float'> {
        let ring: Node<'float'> = float(0);
        for (const layer of this._layers) ring = ring.add(this._getLayerNode(position, layer));
        const fade = float(1).sub(smoothstep(this._fadeStart, this._fadeEnd, cameraDistance));
        return ring.mul(this._glow).mul(fade);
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
}

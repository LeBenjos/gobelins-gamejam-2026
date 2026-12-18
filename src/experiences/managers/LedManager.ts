import { GameState } from '@/constants/GameState';
import { ZoneId } from '@/constants/ZoneId';
import AxisManager from '@/managers/AxisManager';
import DebugManager from '@/managers/DebugManager';
import TickerManager from '@/managers/TickerManager';
import GameModel from '@/models/GameModel';
import HornModel from '@/models/HornModel';
import HullModel from '@/models/HullModel';
import KrakenModel from '@/models/KrakenModel';
import LampModel from '@/models/LampModel';
import LighthouseModel from '@/models/LighthouseModel';
import StormModel from '@/models/StormModel';
import ZoneModel from '@/models/ZoneModel';
import { Action } from '@benjos/cookware';
import { Color, MathUtils } from 'three';
import type { FolderApi } from 'tweakpane';

interface LedParams {
    brightness: number;
    sendInterval: number;
    titleColor: number;
    winColor: number;
    dangerColor: number;
    lightColor: number;
    rainColor: number;
    zoneColors: Record<ZoneId, number>;
    lighthouseGain: number;
    lightningGain: number;
    hornGain: number;
    heatGain: number;
    overloadGain: number;
    overloadBlinkRate: number;
    criticalGain: number;
    criticalRate: number;
    krakenEyeGain: number;
    hitDuration: number;
    gameOverFade: number;
    rainInterval: number;
    rainSpeed: number;
    rainTail: number;
    minDropRate: number;
    maxDropRate: number;
    isFirstLedAtTop: boolean;
}

class LedManager {
    private static readonly _DEBUG_TITLE: string = 'LEDs';
    private static readonly _ZONE_IDS: readonly ZoneId[] = Object.values(ZoneId);
    private static readonly _RAIN_STATES: readonly GameState[] = [
        GameState.MENU,
        GameState.TUTORIAL,
        GameState.CALIBRATION,
        GameState.SAILING,
        GameState.ARRIVAL,
    ];
    private static readonly _QUANTIZE_MASK: number = 0xf8f8f8;
    private static readonly _HEX_RADIX: number = 16;
    private static readonly _HEX_LENGTH: number = 6;
    private static readonly _HEARTBEAT_SHARPNESS: number = 4;
    private static readonly _MAX_DROPS_PER_STRIP: number = 8;
    private static readonly _NO_DROP: number = -1;
    private static readonly _DEFAULT_PARAMS: LedParams = {
        brightness: 1,
        sendInterval: 0.2,
        titleColor: 0x404040,
        winColor: 0xd8cdb4,
        dangerColor: 0xdc171f,
        lightColor: 0xffffff,
        rainColor: 0x707880,
        zoneColors: {
            [ZoneId.NEUTRAL]: 0x080a0e,
            [ZoneId.FOG]: 0x2a2a2a,
            [ZoneId.TYPHOON]: 0x0c1c30,
            [ZoneId.GHOSTS]: 0x141e1a,
            [ZoneId.ROCKS]: 0x101010,
            [ZoneId.KRAKEN]: 0x240406,
        },
        lighthouseGain: 1,
        lightningGain: 1,
        hornGain: 0.4,
        heatGain: 0.5,
        overloadGain: 0.6,
        overloadBlinkRate: 1.25,
        criticalGain: 0.4,
        criticalRate: 1,
        krakenEyeGain: 1,
        hitDuration: 0.6,
        gameOverFade: 3,
        rainInterval: 0.1,
        rainSpeed: 20,
        rainTail: 2,
        minDropRate: 0.6,
        maxDropRate: 2,
        isFirstLedAtTop: false,
    };

    private readonly _params: LedParams = {
        ...LedManager._DEFAULT_PARAMS,
        zoneColors: { ...LedManager._DEFAULT_PARAMS.zoneColors },
    };
    private readonly _color = new Color();
    private readonly _layer = new Color();
    private readonly _uniform = new Color();
    private readonly _ledColor = new Color();
    private _time = 0;
    private _hitTime = LedManager._DEFAULT_PARAMS.hitDuration;
    private _sendTime = 0;
    private _rainTime = 0;
    private _hasEvent = false;
    private _uniformHex = -1;
    private _style = '#000000';
    declare private _stripCount: number;
    declare private _stripLength: number;
    declare private _sentHexes: Int32Array;
    declare private _rain: Float32Array;
    declare private _drops: Float32Array;
    public readonly onColorChange = new Action<[string]>();
    public readonly onLedChange = new Action<[number, number, string]>();

    private static _ToStyle(hex: number): string {
        return `#${hex.toString(LedManager._HEX_RADIX).padStart(LedManager._HEX_LENGTH, '0')}`;
    }

    public init(): void {
        this._stripCount = AxisManager.ledStripCount;
        this._stripLength = AxisManager.ledStripLength;
        this._sentHexes = new Int32Array(this._stripCount * this._stripLength).fill(-1);
        this._rain = new Float32Array(this._stripCount * this._stripLength);
        this._drops = new Float32Array(this._stripCount * LedManager._MAX_DROPS_PER_STRIP).fill(LedManager._NO_DROP);
        TickerManager.add(this._update);
        HullModel.onHit.add(this._onHullHit);
        if (DebugManager.isActive) this._setupDebug();
    }

    private readonly _onHullHit = (): void => {
        this._hitTime = 0;
    };

    private _computeColor(): void {
        this._color.setRGB(0, 0, 0);
        this._hasEvent = false;
        switch (GameModel.state) {
            case GameState.MENU:
            case GameState.TUTORIAL:
            case GameState.INTRO:
                this._addTitle();
                break;
            case GameState.CALIBRATION:
                this._addLighthouse();
                break;
            case GameState.SAILING:
                this._addSea();
                break;
            case GameState.ARRIVAL:
                this._addRelight();
                break;
            case GameState.OUTRO:
            case GameState.REPAIR:
                this._addLayer(this._params.winColor, 1);
                break;
            case GameState.GAME_OVER:
                this._addGameOver();
                break;
        }
        this._addEvent(this._params.dangerColor, Math.max(0, 1 - this._hitTime / this._params.hitDuration));
        this._color.multiplyScalar(this._params.brightness);
    }

    private _addLayer(hex: number, amount: number): void {
        if (amount <= 0) return;
        this._color.add(this._layer.setHex(hex).multiplyScalar(amount));
    }

    private _addEvent(hex: number, amount: number): void {
        if (amount > 0) this._hasEvent = true;
        this._addLayer(hex, amount);
    }

    private _addTitle(): void {
        const { titleColor, dangerColor } = this._params;
        if (LighthouseModel.isGlitching) this._addEvent(dangerColor, 1);
        else this._addLayer(titleColor, 1);
    }

    private _addLighthouse(): void {
        this._addEvent(this._params.dangerColor, LighthouseModel.lightPower * this._params.lighthouseGain);
    }

    private _addRelight(): void {
        const litWeight = GameModel.lighthouseLitWeight;
        const power = GameModel.lighthousePower;
        this._addLayer(this._params.dangerColor, power * (1 - litWeight) * this._params.lighthouseGain);
        this._addLayer(this._params.winColor, power * litWeight);
    }

    private _addSea(): void {
        const { zoneColors, lightColor, lightningGain, hornGain, heatGain } = this._params;
        for (const zone of LedManager._ZONE_IDS) this._addLayer(zoneColors[zone], ZoneModel.getBoatWeight(zone));
        this._addLighthouse();
        this._addEvent(lightColor, StormModel.flash * lightningGain);
        this._addEvent(lightColor, HornModel.reveal * hornGain);
        this._addEvent(lightColor, LampModel.overload * heatGain);
        this._addOverload();
        this._addCritical();
        this._addKrakenEye();
    }

    private _addKrakenEye(): void {
        const glare = Math.max(KrakenModel.eyeOpenness, KrakenModel.eyePulse);
        this._addEvent(this._params.dangerColor, glare * this._params.krakenEyeGain);
    }

    private _addOverload(): void {
        if (!LampModel.isOverloaded) return;
        const { lightColor, overloadGain, overloadBlinkRate } = this._params;
        this._hasEvent = true;
        const isOn = Math.floor(this._time * overloadBlinkRate * 2) % 2 === 0;
        this._addLayer(lightColor, isOn ? overloadGain : 0);
    }

    private _addCritical(): void {
        if (!HullModel.isCritical) return;
        const { dangerColor, criticalGain, criticalRate } = this._params;
        this._hasEvent = true;
        const wave = 0.5 + 0.5 * Math.sin(this._time * criticalRate * Math.PI * 2);
        this._addLayer(dangerColor, Math.pow(wave, LedManager._HEARTBEAT_SHARPNESS) * criticalGain);
    }

    private _addGameOver(): void {
        const { dangerColor, gameOverFade } = this._params;
        this._addEvent(dangerColor, Math.max(0, 1 - GameModel.stateTime / gameOverFade));
    }

    private _isRaining(): boolean {
        return !this._hasEvent && LedManager._RAIN_STATES.includes(GameModel.state);
    }

    private _updateDrops(dt: number): void {
        const { rainSpeed, rainTail, minDropRate, maxDropRate } = this._params;
        const spawnChance = this._isRaining() ? MathUtils.lerp(minDropRate, maxDropRate, StormModel.rain) * dt : 0;
        for (let strip = 0; strip < this._stripCount; strip++) {
            let canSpawn = Math.random() < spawnChance;
            for (let slot = 0; slot < LedManager._MAX_DROPS_PER_STRIP; slot++) {
                const drop = strip * LedManager._MAX_DROPS_PER_STRIP + slot;
                const position = this._drops[drop] ?? LedManager._NO_DROP;
                if (position === LedManager._NO_DROP) {
                    if (!canSpawn) continue;
                    this._drops[drop] = 0;
                    canSpawn = false;
                    continue;
                }
                const next = position + rainSpeed * dt;
                this._drops[drop] = next - rainTail >= this._stripLength ? LedManager._NO_DROP : next;
            }
        }
    }

    private _drawDrops(): void {
        const tail = Math.max(1, Math.round(this._params.rainTail));
        this._rain.fill(0);
        for (let drop = 0; drop < this._drops.length; drop++) {
            const position = this._drops[drop] ?? LedManager._NO_DROP;
            if (position === LedManager._NO_DROP) continue;
            const strip = Math.floor(drop / LedManager._MAX_DROPS_PER_STRIP);
            const head = Math.floor(position);
            for (let step = 0; step < tail; step++) {
                const height = head - step;
                if (height < 0 || height >= this._stripLength) continue;
                const led = strip * this._stripLength + height;
                this._rain[led] = Math.max(this._rain[led] ?? 0, 1 - step / tail);
            }
        }
    }

    private _send(): void {
        const hex = this._color.getHex() & LedManager._QUANTIZE_MASK;
        if (hex !== this._uniformHex && this._sendTime >= this._params.sendInterval) {
            this._sendUniform(hex);
            return;
        }
        if (this._rainTime >= this._params.rainInterval) this._sendRain();
    }

    private _sendUniform(hex: number): void {
        this._uniformHex = hex;
        this._uniform.setHex(hex);
        this._sentHexes.fill(hex);
        this._sendTime = 0;
        this._style = LedManager._ToStyle(hex);
        if (AxisManager.isOnMachine) AxisManager.setStripsColor(this._style);
        this.onColorChange.execute(this._style);
    }

    private _sendRain(): void {
        this._rainTime = 0;
        this._drawDrops();
        for (let led = 0; led < this._sentHexes.length; led++) {
            const hex = this._getRainHex(this._rain[led] ?? 0);
            if (hex === this._sentHexes[led]) continue;
            this._sentHexes[led] = hex;
            this._sendLed(led, hex);
        }
    }

    private _getRainHex(intensity: number): number {
        if (intensity <= 0) return this._uniformHex;
        const amount = intensity * this._params.brightness;
        this._ledColor.copy(this._uniform).add(this._layer.setHex(this._params.rainColor).multiplyScalar(amount));
        return this._ledColor.getHex() & LedManager._QUANTIZE_MASK;
    }

    private _sendLed(led: number, hex: number): void {
        const strip = Math.floor(led / this._stripLength);
        const height = led % this._stripLength;
        const style = LedManager._ToStyle(hex);
        if (AxisManager.isOnMachine) AxisManager.setStripLedColor(strip, this._getLedIndex(height), style);
        this.onLedChange.execute(strip, height, style);
    }

    private _getLedIndex(height: number): number {
        return this._params.isFirstLedAtTop ? height : this._stripLength - 1 - height;
    }

    private readonly _update = (dt: number): void => {
        this._time += dt;
        this._hitTime += dt;
        this._sendTime += dt;
        this._rainTime += dt;
        this._computeColor();
        this._updateDrops(dt);
        this._send();
    };

    private _setupDebug(): void {
        const folder = DebugManager.addFolder(LedManager._DEBUG_TITLE);
        folder.addBinding(this, 'color', { readonly: true });
        folder.addBinding(this._params, 'brightness', { min: 0, max: 2, step: 0.01 });
        folder.addBinding(this._params, 'sendInterval', { min: 0.05, max: 1, step: 0.01 });
        this._setupColorsDebug(folder.addFolder({ title: 'Colors', expanded: false }));
        this._setupEventsDebug(folder.addFolder({ title: 'Events', expanded: false }));
        this._setupRainDebug(folder.addFolder({ title: 'Rain', expanded: false }));
    }

    private _setupColorsDebug(folder: FolderApi): void {
        folder.addBinding(this._params, 'titleColor', { view: 'color' });
        folder.addBinding(this._params, 'winColor', { view: 'color' });
        folder.addBinding(this._params, 'dangerColor', { view: 'color' });
        folder.addBinding(this._params, 'lightColor', { view: 'color' });
        for (const zone of LedManager._ZONE_IDS) {
            folder.addBinding(this._params.zoneColors, zone, { view: 'color' });
        }
    }

    private _setupEventsDebug(folder: FolderApi): void {
        folder.addBinding(this._params, 'lighthouseGain', { min: 0, max: 2, step: 0.01 });
        folder.addBinding(this._params, 'lightningGain', { min: 0, max: 2, step: 0.01 });
        folder.addBinding(this._params, 'hornGain', { min: 0, max: 2, step: 0.01 });
        folder.addBinding(this._params, 'heatGain', { min: 0, max: 2, step: 0.01 });
        folder.addBinding(this._params, 'overloadGain', { min: 0, max: 2, step: 0.01 });
        folder.addBinding(this._params, 'overloadBlinkRate', { min: 0.5, max: 10, step: 0.1 });
        folder.addBinding(this._params, 'criticalGain', { min: 0, max: 2, step: 0.01 });
        folder.addBinding(this._params, 'criticalRate', { min: 0.2, max: 4, step: 0.05 });
        folder.addBinding(this._params, 'krakenEyeGain', { min: 0, max: 2, step: 0.01 });
        folder.addBinding(this._params, 'hitDuration', { min: 0.1, max: 3, step: 0.05 });
        folder.addBinding(this._params, 'gameOverFade', { min: 0.5, max: 10, step: 0.1 });
    }

    private _setupRainDebug(folder: FolderApi): void {
        folder.addBinding(this._params, 'rainColor', { view: 'color' });
        folder.addBinding(this._params, 'rainInterval', { min: 0.02, max: 0.5, step: 0.01 });
        folder.addBinding(this._params, 'rainSpeed', { min: 2, max: 100, step: 1 });
        folder.addBinding(this._params, 'rainTail', { min: 1, max: 10, step: 1 });
        folder.addBinding(this._params, 'minDropRate', { min: 0, max: 10, step: 0.1 });
        folder.addBinding(this._params, 'maxDropRate', { min: 0, max: 20, step: 0.1 });
        folder.addBinding(this._params, 'isFirstLedAtTop');
    }

    public get color(): string {
        return this._style;
    }
}

export default new LedManager();

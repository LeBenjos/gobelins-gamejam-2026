import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import type Waves from '@/tools/Waves';
import type { WaveSurface } from '@/tools/Waves';
import type { OceanBand } from '@/utils/OceanSpectrumUtils';
import { Color, type Texture } from 'three';
import {
    cameraPosition,
    color,
    float,
    Fn,
    If,
    mix,
    modelWorldMatrix,
    positionGeometry,
    positionWorld,
    smoothstep,
    texture,
    transformNormalToView,
    uniform,
    vec2,
    vec3,
    vec4,
    vertexStage,
} from 'three/tsl';
import {
    MeshStandardNodeMaterial,
    type MeshStandardNodeMaterialParameters,
    type Node,
    type UniformNode,
} from 'three/webgpu';

interface RippleSample {
    slope: Node<'vec2'>;
    length: Node<'float'>;
    crest: Node<'float'>;
}

interface Lobe {
    position: Node<'vec3'>;
    radius: Node<'float'>;
    strength: Node<'float'>;
}

interface RippleTap {
    angle: number;
    scale: number;
}

export default class WaterThreeMaterial extends MeshStandardNodeMaterial {
    private static readonly _DEFAULT_DEEP_COLOR: number = 0x050505;
    private static readonly _DEFAULT_FOAM_COLOR: number = 0xd0d0d0;
    private static readonly _DEFAULT_FOAM_THRESHOLD: number = 0.55;
    private static readonly _DEFAULT_RIPPLE_STRENGTH: number = 0.6;
    private static readonly _DEFAULT_BASE_ROUGHNESS: number = 0.07;
    private static readonly _DEFAULT_TOKSVIG: number = 0.4;
    private static readonly _DEFAULT_MIST_LOBE: number = 0.8;
    private static readonly _DEFAULT_STREAK_LOBE: number = 1.5;
    private static readonly _DEFAULT_LANTERN_LOBE: number = 0.04;
    private static readonly _DEFAULT_TRANSLUCENCY: number = 0.35;
    private static readonly _DEFAULT_SKY: number = 0.006;
    private static readonly _DEFAULT_SPEED_SCALE: number = 1;
    private static readonly _LAMP_COLOR: number = 0xf4f4f4;
    private static readonly _MIST_SOURCE_RATIO: number = 0.8;
    private static readonly _STREAK_HEIGHT: number = 3;
    private static readonly _STREAK_SOURCE_RADIUS: number = 0.5;
    private static readonly _LANTERN_SOURCE_RADIUS: number = 0.35;
    private static readonly _MIN_LIGHT_DISTANCE: number = 0.5;
    private static readonly _MIN_LIT: number = 0.001;
    private static readonly _MIN_ALPHA: number = 0.002;
    private static readonly _MIN_NORMAL_LENGTH: number = 0.05;
    private static readonly _MIN_VIEW_HALF_SQUARED: number = 0.05;
    private static readonly _VISIBILITY_FACTOR: number = 0.25;
    private static readonly _FRESNEL_BASE: number = 0.02;
    private static readonly _FRESNEL_POWER: number = 5;
    private static readonly _TRANSLUCENCY_POWER: number = 3;
    private static readonly _FOAM_SOFTNESS: number = 0.25;
    private static readonly _FOAM_TILES_PER_METER: number = 0.3;
    private static readonly _FOAM_DRIFT_SPEED: number = 0.15;
    private static readonly _FOAM_BREAKUP: number = 0.5;
    private static readonly _CREST_START: number = -0.2;
    private static readonly _CREST_END: number = 0.8;
    private static readonly _RIPPLE_CREST_GAIN: number = 3;
    private static readonly _TAP_ANGLE: number = 0.4;
    private static readonly _TAP_SCALE: number = 1.31;
    private static readonly _DEFAULT_PARAMETERS: MeshStandardNodeMaterialParameters = {
        roughness: 0.1,
        metalness: 0,
    };

    private readonly _deepColor: UniformNode<'color', Color> = uniform(
        new Color(WaterThreeMaterial._DEFAULT_DEEP_COLOR)
    );
    private readonly _foamColor: UniformNode<'color', Color> = uniform(
        new Color(WaterThreeMaterial._DEFAULT_FOAM_COLOR)
    );
    private readonly _foamThreshold: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_FOAM_THRESHOLD);
    private readonly _rippleStrength: UniformNode<'float', number> = uniform(
        WaterThreeMaterial._DEFAULT_RIPPLE_STRENGTH
    );
    private readonly _baseRoughness: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_BASE_ROUGHNESS);
    private readonly _toksvig: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_TOKSVIG);
    private readonly _mistLobe: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_MIST_LOBE);
    private readonly _streakLobe: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_STREAK_LOBE);
    private readonly _lanternLobe: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_LANTERN_LOBE);
    private readonly _translucency: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_TRANSLUCENCY);
    private readonly _sky: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_SKY);
    private readonly _speedScale: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_SPEED_SCALE);
    private readonly _waves: Waves;
    private readonly _waveSurface: WaveSurface;
    private readonly _gridXZ: Node<'vec2'>;
    private readonly _viewDirection: Node<'vec3'>;
    private readonly _crest: Node<'float'>;
    private readonly _foam: Node<'float'>;
    private readonly _ripple: RippleSample;
    private readonly _surfaceNormal: Node<'vec3'>;
    private readonly _alpha: Node<'float'>;

    constructor(
        waves: Waves,
        foamMap: Texture,
        bands: OceanBand[],
        lantern: LanternThreeShader,
        lampBeam: LampBeamThreeShader
    ) {
        super(WaterThreeMaterial._DEFAULT_PARAMETERS);
        this._waves = waves;
        this._waveSurface = waves.getSurface(this._generateGridNode());
        this._gridXZ = vertexStage(this._generateGridNode());
        this._viewDirection = cameraPosition.sub(positionWorld).normalize();
        this._crest = this._generateCrestNode();
        this._foam = this._generateFoamNode(foamMap);
        this._ripple = this._generateRipple(bands);
        this._surfaceNormal = this._generateSurfaceNormalNode();
        this._alpha = this._generateAlphaNode();
        this.positionNode = positionGeometry.add(this._waveSurface.displacement);
        this.colorNode = mix(this._deepColor, this._foamColor, this._foam);
        this.normalNode = transformNormalToView(this._surfaceNormal);
        this.roughnessNode = this._alpha.sqrt();
        this.emissiveNode = this._generateEmissiveNode(lantern, lampBeam);
    }

    private _generateGridNode(): Node<'vec2'> {
        return modelWorldMatrix.mul(vec4(positionGeometry, 1)).xz;
    }

    private _generateCrestNode(): Node<'float'> {
        return smoothstep(
            WaterThreeMaterial._CREST_START,
            WaterThreeMaterial._CREST_END,
            vertexStage(this._waveSurface.crest)
        );
    }

    private _generateFoamNode(foamMap: Texture): Node<'float'> {
        const drift = vec2(0, this._waves.timeNode.mul(WaterThreeMaterial._FOAM_DRIFT_SPEED));
        const breakup = texture(foamMap, this._gridXZ.mul(WaterThreeMaterial._FOAM_TILES_PER_METER).add(drift)).r;
        const fold = vertexStage(this._waveSurface.fold).add(breakup.sub(0.5).mul(WaterThreeMaterial._FOAM_BREAKUP));
        return smoothstep(this._foamThreshold, this._foamThreshold.add(WaterThreeMaterial._FOAM_SOFTNESS), fold);
    }

    private _generateRipple(bands: OceanBand[]): RippleSample {
        const time = this._waves.timeNode.mul(this._speedScale);
        const wind = this._waves.windAngle;
        const taps: RippleTap[] = [
            { angle: wind - WaterThreeMaterial._TAP_ANGLE, scale: 1 },
            { angle: wind + WaterThreeMaterial._TAP_ANGLE, scale: WaterThreeMaterial._TAP_SCALE },
        ];
        const share = 1 / (bands.length * taps.length - 1);
        let slope: Node<'vec2'> = vec2(0, 0);
        let length: Node<'float'> = float(0);
        let crest: Node<'float'> = float(0);
        bands.forEach((band, index) => {
            const bandTaps = index === bands.length - 1 ? taps.slice(0, 1) : taps;
            const weight = Math.sqrt(1 / bandTaps.length);
            bandTaps.forEach((tap) => {
                const direction = vec2(Math.sin(tap.angle), Math.cos(tap.angle));
                const coordinates = this._gridXZ
                    .mul(tap.scale)
                    .sub(direction.mul(time.mul(band.speed * tap.scale)))
                    .div(band.worldSize);
                const sample = texture(band.texture, coordinates);
                const normal = vec3(sample.r.mul(2).sub(1), sample.b, sample.g.mul(2).sub(1));
                slope = slope.add(normal.xz.mul(weight));
                length = length.add(normal.length().mul(share));
                crest = crest.add(sample.a.mul(share));
            });
        });
        return { slope, length, crest: crest.mul(WaterThreeMaterial._RIPPLE_CREST_GAIN).clamp(0, 1) };
    }

    private _generateSurfaceNormalNode(): Node<'vec3'> {
        const slope = this._ripple.slope.mul(this._rippleStrength).mul(float(1).sub(this._foam));
        return vertexStage(this._waveSurface.normal)
            .normalize()
            .add(vec3(slope.x, 0, slope.y))
            .normalize();
    }

    private _generateAlphaNode(): Node<'float'> {
        const length = this._ripple.length.max(WaterThreeMaterial._MIN_NORMAL_LENGTH);
        const variance = float(1).sub(length).div(length).mul(this._toksvig);
        const base = this._baseRoughness.mul(this._baseRoughness);
        const alpha = base.mul(base).add(variance).sqrt().max(WaterThreeMaterial._MIN_ALPHA).min(1);
        return mix(alpha, float(1), this._foam);
    }

    private _getFresnelNode(cosine: Node<'float'>): Node<'float'> {
        return float(WaterThreeMaterial._FRESNEL_BASE).add(
            float(1 - WaterThreeMaterial._FRESNEL_BASE).mul(float(1).sub(cosine).pow(WaterThreeMaterial._FRESNEL_POWER))
        );
    }

    private _getLobeNode(lobe: Lobe, normal: Node<'vec3'>, alpha: Node<'float'>): Node<'float'> {
        const toLight = lobe.position.sub(positionWorld);
        const distance = toLight.length().max(WaterThreeMaterial._MIN_LIGHT_DISTANCE);
        const lightDirection = toLight.div(distance);
        const half = lightDirection.add(this._viewDirection).normalize();
        const normalHalf = normal.dot(half).clamp(0, 1);
        const viewHalf = this._viewDirection.dot(half).max(0);
        const normalLight = normal.dot(lightDirection).max(0);
        const areaAlpha = alpha.add(lobe.radius.div(distance.mul(2))).min(1);
        const alphaSquared = areaAlpha.mul(areaAlpha);
        const denominator = normalHalf.mul(normalHalf).mul(alphaSquared.sub(1)).add(1);
        const distribution = alphaSquared.div(denominator.mul(denominator).mul(Math.PI));
        const energy = alpha.div(areaAlpha).pow(2);
        const visibility = float(WaterThreeMaterial._VISIBILITY_FACTOR).div(
            viewHalf.mul(viewHalf).max(WaterThreeMaterial._MIN_VIEW_HALF_SQUARED)
        );
        return distribution
            .mul(energy)
            .mul(this._getFresnelNode(viewHalf))
            .mul(visibility)
            .mul(normalLight)
            .mul(lobe.strength);
    }

    private _getTranslucencyNode(lightPosition: Node<'vec3'>, lit: Node<'float'>, thin: Node<'float'>): Node<'float'> {
        const lightDirection = lightPosition.sub(positionWorld).normalize();
        const through = this._viewDirection
            .negate()
            .dot(lightDirection)
            .max(0)
            .pow(WaterThreeMaterial._TRANSLUCENCY_POWER);
        return thin.mul(through).mul(lit).mul(this._translucency);
    }

    private _generateSpecularNode(
        lantern: LanternThreeShader,
        lampBeam: LampBeamThreeShader,
        beamLit: Node<'float'>,
        lanternFalloff: Node<'float'>
    ): Node<'float'> {
        return Fn(() => {
            const normal = this._surfaceNormal.toVar();
            const alpha = this._alpha.toVar();
            const thin = this._crest.max(this._ripple.crest).pow(2).toVar();
            const lit = beamLit.max(lanternFalloff).toVar();
            const specular = float(0).toVar();
            If(lit.greaterThan(WaterThreeMaterial._MIN_LIT), () => {
                const mist = this._getLobeNode(
                    {
                        position: lampBeam.glowCenter,
                        radius: lampBeam.glowCenter
                            .sub(lampBeam.pivot)
                            .length()
                            .mul(lampBeam.coneTan)
                            .mul(WaterThreeMaterial._MIST_SOURCE_RATIO),
                        strength: lampBeam.power.mul(lit).mul(this._mistLobe),
                    },
                    normal,
                    alpha
                );
                const streak = this._getLobeNode(
                    {
                        position: lampBeam.glowCenter.add(vec3(0, WaterThreeMaterial._STREAK_HEIGHT, 0)),
                        radius: float(WaterThreeMaterial._STREAK_SOURCE_RADIUS),
                        strength: lampBeam.power.mul(beamLit.sqrt()).mul(this._streakLobe),
                    },
                    normal,
                    alpha
                );
                const lanternSpecular = this._getLobeNode(
                    {
                        position: lantern.position,
                        radius: float(WaterThreeMaterial._LANTERN_SOURCE_RADIUS),
                        strength: lanternFalloff.mul(this._lanternLobe),
                    },
                    normal,
                    alpha
                );
                const translucency = this._getTranslucencyNode(lampBeam.glowCenter, beamLit, thin).add(
                    this._getTranslucencyNode(lantern.position, lanternFalloff, thin)
                );
                specular.assign(mist.add(streak).add(lanternSpecular).add(translucency));
            });
            return specular;
        })();
    }

    private _generateEmissiveNode(lantern: LanternThreeShader, lampBeam: LampBeamThreeShader): Node<'vec3'> {
        const notFoam = float(1).sub(this._foam);
        const beamLit = lampBeam.getShapeNode(positionWorld);
        const lanternFalloff = lantern.getFalloffNode(positionWorld);
        const specular = this._generateSpecularNode(lantern, lampBeam, beamLit, lanternFalloff);
        const sky = this._getFresnelNode(this._surfaceNormal.dot(this._viewDirection).max(0)).mul(this._sky);
        const foamLit = this._foamColor.mul(this._foam).mul(lantern.getLightNode(positionWorld, this._surfaceNormal));
        return color(WaterThreeMaterial._LAMP_COLOR).mul(specular.mul(notFoam)).add(sky.mul(notFoam)).add(foamLit);
    }

    public get deepColor(): Color {
        return this._deepColor.value;
    }

    public get foamColor(): Color {
        return this._foamColor.value;
    }

    public get foamThreshold(): UniformNode<'float', number> {
        return this._foamThreshold;
    }

    public get rippleStrength(): UniformNode<'float', number> {
        return this._rippleStrength;
    }

    public get baseRoughness(): UniformNode<'float', number> {
        return this._baseRoughness;
    }

    public get toksvig(): UniformNode<'float', number> {
        return this._toksvig;
    }

    public get mistLobe(): UniformNode<'float', number> {
        return this._mistLobe;
    }

    public get streakLobe(): UniformNode<'float', number> {
        return this._streakLobe;
    }

    public get lanternLobe(): UniformNode<'float', number> {
        return this._lanternLobe;
    }

    public get translucency(): UniformNode<'float', number> {
        return this._translucency;
    }

    public get sky(): UniformNode<'float', number> {
        return this._sky;
    }

    public get speedScale(): UniformNode<'float', number> {
        return this._speedScale;
    }
}

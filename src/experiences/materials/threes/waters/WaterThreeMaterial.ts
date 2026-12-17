import type HornThreeShader from '@/shaders/threes/HornThreeShader';
import type LampBeamThreeShader from '@/shaders/threes/LampBeamThreeShader';
import type GhostLightsThreeShader from '@/shaders/threes/GhostLightsThreeShader';
import type LanternThreeShader from '@/shaders/threes/LanternThreeShader';
import type NoisyFogThreeShader from '@/shaders/threes/NoisyFogThreeShader';
import type RainRipplesThreeShader from '@/shaders/threes/RainRipplesThreeShader';
import type Waves from '@/tools/Waves';
import type { WaveSurface } from '@/tools/Waves';
import type { OceanBand } from '@/utils/OceanSpectrumUtils';
import { Color, type Texture } from 'three';
import {
    atan,
    cameraPosition,
    color,
    cos,
    float,
    Fn,
    If,
    log,
    materialRoughness,
    max,
    mix,
    modelWorldMatrix,
    output,
    positionGeometry,
    positionWorld,
    sin,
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

interface Lobe {
    position: Node<'vec3'>;
    radius: Node<'float'>;
    strength: Node<'float'>;
}

export default class WaterThreeMaterial extends MeshStandardNodeMaterial {
    private static readonly _DEFAULT_DEEP_COLOR: number = 0x040506;
    private static readonly _DEFAULT_SCATTER_COLOR: number = 0x5d6a6c;
    private static readonly _DEFAULT_FOAM_COLOR: number = 0xd0d0d0;
    private static readonly _DEFAULT_FOAM_THRESHOLD: number = 0.55;
    private static readonly _DEFAULT_RIPPLE_STRENGTH: number = 1;
    private static readonly _DEFAULT_RIPPLE_SPEED: number = 0.35;
    private static readonly _DEFAULT_FAR_ROUGHNESS: number = 0.3;
    private static readonly _DEFAULT_SCATTER: number = 0.3;
    private static readonly _DEFAULT_LANTERN_SCATTER: number = 0.08;
    private static readonly _DEFAULT_MIST_LOBE: number = 0.8;
    private static readonly _DEFAULT_STREAK_LOBE: number = 1.5;
    private static readonly _DEFAULT_LANTERN_LOBE: number = 0.05;
    private static readonly _LAMP_COLOR: number = 0xf4f4f4;
    private static readonly _MIST_SOURCE_RATIO: number = 0.8;
    private static readonly _STREAK_HEIGHT: number = 3;
    private static readonly _STREAK_SOURCE_RADIUS: number = 0.5;
    private static readonly _LANTERN_SOURCE_RADIUS: number = 1.2;
    private static readonly _LANTERN_RING_RATIO: number = 0.3;
    private static readonly _MIN_LIGHT_DISTANCE: number = 0.5;
    private static readonly _MIN_LIT: number = 0.001;
    private static readonly _MIN_VIEW_HALF_SQUARED: number = 0.05;
    private static readonly _VISIBILITY_FACTOR: number = 0.25;
    private static readonly _FRESNEL_BASE: number = 0.02;
    private static readonly _FRESNEL_POWER: number = 5;
    private static readonly _THICKNESS_BASE: number = 0.6;
    private static readonly _RIPPLE_FADE_START: number = 30;
    private static readonly _RIPPLE_FADE_END: number = 90;
    private static readonly _STORM_RIPPLE_BOOST: number = 0.6;
    private static readonly _STORM_SWELL_START: number = 1.3;
    private static readonly _STORM_SWELL_END: number = 2.6;
    private static readonly _ROUGHNESS_FADE_START: number = 10;
    private static readonly _ROUGHNESS_FADE_END: number = 60;
    private static readonly _FOAM_SOFTNESS: number = 0.25;
    private static readonly _FOAM_TILES_PER_METER: number = 0.3;
    private static readonly _FOAM_DRIFT_SPEED: number = 0.15;
    private static readonly _FOAM_BREAKUP: number = 0.5;
    private static readonly _CREST_START: number = -0.2;
    private static readonly _CREST_END: number = 0.8;
    private static readonly _HORN_EDGE_FADE: number = 8;
    private static readonly _WHIRLPOOL_STREAKS: number = 7;
    private static readonly _WHIRLPOOL_MIN_DISTANCE: number = 0.01;
    private static readonly _WHIRLPOOL_STREAK_LOW: number = 0.4;
    private static readonly _WHIRLPOOL_STREAK_HIGH: number = 0.85;
    private static readonly _WHIRLPOOL_EYE_START: number = 0.4;
    private static readonly _WHIRLPOOL_EYE_END: number = 1;
    private static readonly _WHIRLPOOL_OUTER_START: number = 0.45;
    private static readonly _WHIRLPOOL_OUTER_END: number = 0.95;
    private static readonly _WHIRLPOOL_COLLAR_START: number = 1.2;
    private static readonly _WHIRLPOOL_COLLAR_END: number = 2.8;
    private static readonly _WHIRLPOOL_MIN_BREAKUP: number = 0.4;
    private static readonly _DEFAULT_WHIRLPOOL_SPIN: number = 1.5;
    private static readonly _DEFAULT_WHIRLPOOL_TWIST: number = 25;
    private static readonly _DEFAULT_WHIRLPOOL_FOAM: number = 1.6;
    private static readonly _DEFAULT_WHIRLPOOL_COLLAR: number = 1;
    private static readonly _DEFAULT_WHIRLPOOL_GLINT: number = 3;
    private static readonly _DEFAULT_PARAMETERS: MeshStandardNodeMaterialParameters = {
        roughness: 0.06,
        metalness: 0,
    };

    private readonly _deepColor: UniformNode<'color', Color> = uniform(
        new Color(WaterThreeMaterial._DEFAULT_DEEP_COLOR)
    );
    private readonly _scatterColor: UniformNode<'color', Color> = uniform(
        new Color(WaterThreeMaterial._DEFAULT_SCATTER_COLOR)
    );
    private readonly _foamColor: UniformNode<'color', Color> = uniform(
        new Color(WaterThreeMaterial._DEFAULT_FOAM_COLOR)
    );
    private readonly _foamThreshold: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_FOAM_THRESHOLD);
    private readonly _rippleStrength: UniformNode<'float', number> = uniform(
        WaterThreeMaterial._DEFAULT_RIPPLE_STRENGTH
    );
    private readonly _rippleSpeed: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_RIPPLE_SPEED);
    private readonly _farRoughness: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_FAR_ROUGHNESS);
    private readonly _scatter: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_SCATTER);
    private readonly _lanternScatter: UniformNode<'float', number> = uniform(
        WaterThreeMaterial._DEFAULT_LANTERN_SCATTER
    );
    private readonly _mistLobe: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_MIST_LOBE);
    private readonly _streakLobe: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_STREAK_LOBE);
    private readonly _lanternLobe: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_LANTERN_LOBE);
    private readonly _whirlpoolSpin: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_WHIRLPOOL_SPIN);
    private readonly _whirlpoolTwist: UniformNode<'float', number> = uniform(
        WaterThreeMaterial._DEFAULT_WHIRLPOOL_TWIST
    );
    private readonly _whirlpoolFoam: UniformNode<'float', number> = uniform(WaterThreeMaterial._DEFAULT_WHIRLPOOL_FOAM);
    private readonly _whirlpoolCollar: UniformNode<'float', number> = uniform(
        WaterThreeMaterial._DEFAULT_WHIRLPOOL_COLLAR
    );
    private readonly _whirlpoolGlint: UniformNode<'float', number> = uniform(
        WaterThreeMaterial._DEFAULT_WHIRLPOOL_GLINT
    );
    private readonly _waves: Waves;
    private readonly _waveSurface: WaveSurface;
    private readonly _gridXZ: Node<'vec2'>;
    private readonly _viewDirection: Node<'vec3'>;
    private readonly _cameraDistance: Node<'float'>;
    private readonly _storm: Node<'float'>;
    private readonly _crest: Node<'float'>;
    private readonly _whirlpoolArea: Node<'float'>;
    private readonly _foam: Node<'float'>;
    private readonly _surfaceNormal: Node<'vec3'>;
    private readonly _alpha: Node<'float'>;

    constructor(
        waves: Waves,
        foamMap: Texture,
        bands: OceanBand[],
        lantern: LanternThreeShader,
        ghostLights: GhostLightsThreeShader,
        lampBeam: LampBeamThreeShader,
        horn: HornThreeShader,
        noisyFog: NoisyFogThreeShader,
        rainRipples: RainRipplesThreeShader,
        size: number
    ) {
        super(WaterThreeMaterial._DEFAULT_PARAMETERS);
        this._waves = waves;
        this._waveSurface = waves.getSurface(this._generateGridNode());
        this._gridXZ = vertexStage(this._generateGridNode());
        this._viewDirection = cameraPosition.sub(positionWorld).normalize();
        this._cameraDistance = positionWorld.distance(cameraPosition);
        this._storm = smoothstep(
            WaterThreeMaterial._STORM_SWELL_START,
            WaterThreeMaterial._STORM_SWELL_END,
            waves.swellNode
        );
        this._crest = this._generateCrestNode();
        this._whirlpoolArea = this._generateWhirlpoolAreaNode();
        this._foam = this._generateFoamNode(foamMap);
        this._surfaceNormal = this._generateSurfaceNormalNode(bands);
        this._alpha = this._generateAlphaNode();
        this.positionNode = positionGeometry.add(this._waveSurface.displacement);
        this.colorNode = mix(this._deepColor, this._foamColor, this._foam);
        this.normalNode = transformNormalToView(this._surfaceNormal);
        this.roughnessNode = this._alpha.sqrt();
        this.emissiveNode = this._generateEmissiveNode(lantern, ghostLights, lampBeam, rainRipples);
        this.outputNode = vec4(output.rgb.add(this._generateUnfoggedLightNode(horn, noisyFog, size)), output.a);
    }

    private _generateUnfoggedLightNode(
        horn: HornThreeShader,
        noisyFog: NoisyFogThreeShader,
        size: number
    ): Node<'vec3'> {
        const border = positionGeometry.xz.abs();
        const edgeDistance = float(size / 2).sub(max(border.x, border.y));
        const inPlane = smoothstep(0, WaterThreeMaterial._HORN_EDGE_FADE, edgeDistance);
        const whirlpoolLight = noisyFog.flashNode.add(horn.getRevealNode(positionWorld).min(1));
        const whirlpoolFoam = this._foamColor.mul(this._foam).mul(this._whirlpoolArea).mul(whirlpoolLight);
        return horn.getWaveLightNode(positionWorld).add(whirlpoolFoam).mul(inPlane);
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
        const fold = vertexStage(this._waveSurface.fold)
            .add(breakup.sub(0.5).mul(WaterThreeMaterial._FOAM_BREAKUP))
            .add(this._generateWhirlpoolFoamNode(foamMap, drift));
        return smoothstep(this._foamThreshold, this._foamThreshold.add(WaterThreeMaterial._FOAM_SOFTNESS), fold);
    }

    private _generateWhirlpoolAreaNode(): Node<'float'> {
        const whirlpool = this._waves.whirlpoolNode;
        const eye = this._waves.whirlpoolEyeNode;
        const distance = this._gridXZ.sub(whirlpool.xy).length();
        const inner = smoothstep(
            eye.mul(WaterThreeMaterial._WHIRLPOOL_EYE_START),
            eye.mul(WaterThreeMaterial._WHIRLPOOL_EYE_END),
            distance
        );
        const outer = float(1).sub(
            smoothstep(
                whirlpool.z.mul(WaterThreeMaterial._WHIRLPOOL_OUTER_START),
                whirlpool.z.mul(WaterThreeMaterial._WHIRLPOOL_OUTER_END),
                distance
            )
        );
        return inner.mul(outer).mul(whirlpool.w);
    }

    private _generateWhirlpoolFoamNode(foamMap: Texture, drift: Node<'vec2'>): Node<'float'> {
        const whirlpool = this._waves.whirlpoolNode;
        const offset = this._gridXZ.sub(whirlpool.xy);
        const distance = offset.length();
        const turn = this._waves.timeNode.mul(this._whirlpoolSpin);
        const streaks = sin(
            atan(offset.y, offset.x)
                .mul(WaterThreeMaterial._WHIRLPOOL_STREAKS)
                .sub(log(distance.max(WaterThreeMaterial._WHIRLPOOL_MIN_DISTANCE)).mul(this._whirlpoolTwist))
                .sub(turn)
        )
            .mul(0.5)
            .add(0.5);
        const rotation = turn.div(WaterThreeMaterial._WHIRLPOOL_STREAKS).negate();
        const cosine = cos(rotation);
        const sine = sin(rotation);
        const source = whirlpool.xy.add(
            vec2(offset.x.mul(cosine).sub(offset.y.mul(sine)), offset.x.mul(sine).add(offset.y.mul(cosine)))
        );
        const breakup = texture(foamMap, source.mul(WaterThreeMaterial._FOAM_TILES_PER_METER).add(drift)).r;
        const collar = float(1)
            .sub(
                smoothstep(
                    this._waves.whirlpoolEyeNode.mul(WaterThreeMaterial._WHIRLPOOL_COLLAR_START),
                    this._waves.whirlpoolEyeNode.mul(WaterThreeMaterial._WHIRLPOOL_COLLAR_END),
                    distance
                )
            )
            .mul(this._whirlpoolCollar);
        const swirl = smoothstep(
            WaterThreeMaterial._WHIRLPOOL_STREAK_LOW,
            WaterThreeMaterial._WHIRLPOOL_STREAK_HIGH,
            streaks
        )
            .max(collar)
            .mul(mix(float(WaterThreeMaterial._WHIRLPOOL_MIN_BREAKUP), float(1), breakup));
        return swirl.mul(this._whirlpoolArea).mul(this._whirlpoolFoam);
    }

    private _getRippleSlopeNode(band: OceanBand): Node<'vec2'> {
        const angle = this._waves.windAngleNode.add(band.rotation);
        const rotationCosine = cos(angle);
        const rotationSine = sin(angle);
        const local = vec2(
            this._gridXZ.x.mul(rotationCosine).sub(this._gridXZ.y.mul(rotationSine)),
            this._gridXZ.x.mul(rotationSine).add(this._gridXZ.y.mul(rotationCosine))
        ).div(band.worldSize);
        const sample = texture(band.texture, local);
        const phase = this._waves.timeNode.mul(this._rippleSpeed).mul(band.angularFrequency);
        const slope = sample.rg
            .mul(2)
            .sub(1)
            .mul(cos(phase))
            .add(sample.ba.mul(2).sub(1).mul(sin(phase)))
            .mul(band.slopeScale);
        return vec2(
            slope.x.mul(rotationCosine).add(slope.y.mul(rotationSine)),
            slope.y.mul(rotationCosine).sub(slope.x.mul(rotationSine))
        );
    }

    private _generateSurfaceNormalNode(bands: OceanBand[]): Node<'vec3'> {
        let slope: Node<'vec2'> = vec2(0, 0);
        for (const band of bands) slope = slope.add(this._getRippleSlopeNode(band));
        const fade = float(1).sub(
            smoothstep(WaterThreeMaterial._RIPPLE_FADE_START, WaterThreeMaterial._RIPPLE_FADE_END, this._cameraDistance)
        );
        const strength = this._rippleStrength
            .mul(this._storm.mul(WaterThreeMaterial._STORM_RIPPLE_BOOST).add(1))
            .mul(fade)
            .mul(float(1).sub(this._foam));
        const ripple = slope.mul(strength);
        return vertexStage(this._waveSurface.normal)
            .normalize()
            .add(vec3(ripple.x.negate(), 0, ripple.y.negate()))
            .normalize();
    }

    private _generateAlphaNode(): Node<'float'> {
        const distance = smoothstep(
            WaterThreeMaterial._ROUGHNESS_FADE_START,
            WaterThreeMaterial._ROUGHNESS_FADE_END,
            this._cameraDistance
        );
        const roughness = mix(materialRoughness, this._farRoughness, distance);
        return mix(roughness.mul(roughness), float(1), this._foam);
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

    private _generateReflectionNode(
        lantern: LanternThreeShader,
        lampBeam: LampBeamThreeShader,
        rainRipples: RainRipplesThreeShader,
        beamLit: Node<'float'>,
        lanternFalloff: Node<'float'>,
        ghostFalloff: Node<'float'>
    ): Node<'float'> {
        return Fn(() => {
            const normal = this._surfaceNormal.toVar();
            const alpha = this._alpha.toVar();
            const lit = beamLit.max(lanternFalloff).max(ghostFalloff).toVar();
            const reflection = float(0).toVar();
            If(lit.greaterThan(WaterThreeMaterial._MIN_LIT), () => {
                const mist = this._getLobeNode(
                    {
                        position: lampBeam.glowCenter,
                        radius: lampBeam.glowCenter
                            .sub(lampBeam.pivot)
                            .length()
                            .mul(lampBeam.coneTan)
                            .mul(WaterThreeMaterial._MIST_SOURCE_RATIO),
                        strength: lampBeam.power.mul(beamLit).mul(this._mistLobe),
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
                const ringLight = lampBeam.power
                    .mul(beamLit)
                    .add(lanternFalloff.add(ghostFalloff).mul(WaterThreeMaterial._LANTERN_RING_RATIO));
                const rings = rainRipples.getRingNode(this._gridXZ, this._cameraDistance).mul(ringLight);
                reflection.assign(mist.add(streak).add(lanternSpecular).add(rings));
            });
            return reflection;
        })();
    }

    private _generateEmissiveNode(
        lantern: LanternThreeShader,
        ghostLights: GhostLightsThreeShader,
        lampBeam: LampBeamThreeShader,
        rainRipples: RainRipplesThreeShader
    ): Node<'vec3'> {
        const notFoam = float(1).sub(this._foam);
        const beamLit = lampBeam.getShapeNode(positionWorld);
        const lanternFalloff = lantern.getFalloffNode(positionWorld);
        const ghostFalloff = ghostLights.getFalloffNode(positionWorld);
        const thickness = this._crest
            .mul(1 - WaterThreeMaterial._THICKNESS_BASE)
            .add(WaterThreeMaterial._THICKNESS_BASE);
        const volume = this._scatterColor
            .mul(
                lampBeam.power
                    .mul(beamLit)
                    .mul(this._scatter)
                    .add(lanternFalloff.add(ghostFalloff).mul(this._lanternScatter))
            )
            .mul(thickness);
        const reflection = this._generateReflectionNode(
            lantern,
            lampBeam,
            rainRipples,
            beamLit,
            lanternFalloff,
            ghostFalloff
        );
        const foamLight = lantern
            .getLightNode(positionWorld, this._surfaceNormal)
            .add(lampBeam.power.mul(beamLit).mul(this._whirlpoolArea).mul(this._whirlpoolGlint));
        const foamLit = this._foamColor.mul(this._foam).mul(foamLight);
        return color(WaterThreeMaterial._LAMP_COLOR).mul(reflection).add(volume).mul(notFoam).add(foamLit);
    }

    public get deepColor(): Color {
        return this._deepColor.value;
    }

    public get scatterColor(): Color {
        return this._scatterColor.value;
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

    public get rippleSpeed(): UniformNode<'float', number> {
        return this._rippleSpeed;
    }

    public get farRoughness(): UniformNode<'float', number> {
        return this._farRoughness;
    }

    public get scatter(): UniformNode<'float', number> {
        return this._scatter;
    }

    public get lanternScatter(): UniformNode<'float', number> {
        return this._lanternScatter;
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

    public get whirlpoolSpin(): UniformNode<'float', number> {
        return this._whirlpoolSpin;
    }

    public get whirlpoolTwist(): UniformNode<'float', number> {
        return this._whirlpoolTwist;
    }

    public get whirlpoolFoam(): UniformNode<'float', number> {
        return this._whirlpoolFoam;
    }

    public get whirlpoolCollar(): UniformNode<'float', number> {
        return this._whirlpoolCollar;
    }

    public get whirlpoolGlint(): UniformNode<'float', number> {
        return this._whirlpoolGlint;
    }
}

#include <fog_pars_fragment>

uniform vec3 uColor;
uniform float uIntensity;
uniform float uLengthFalloff;
uniform float uEdgeFalloff;

varying float vAlong;
varying vec3 vNormal;
varying vec3 vViewDirection;

void main() {
    float along = pow(clamp(1.0 - vAlong, 0.0, 1.0), uLengthFalloff);
    float facing = abs(dot(normalize(vNormal), normalize(vViewDirection)));
    float strength = uIntensity * along * pow(facing, uEdgeFalloff);
    #ifdef USE_FOG
        #ifdef FOG_EXP2
            float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
        #else
            float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
        #endif
        strength *= 1.0 - fogFactor;
    #endif
    gl_FragColor = vec4(uColor * strength, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}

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
    float alpha = uIntensity * along * pow(facing, uEdgeFalloff);
    gl_FragColor = vec4(uColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}

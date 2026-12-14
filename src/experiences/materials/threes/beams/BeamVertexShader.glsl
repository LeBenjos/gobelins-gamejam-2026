#include <fog_pars_vertex>

varying float vAlong;
varying vec3 vNormal;
varying vec3 vViewDirection;

void main() {
    vAlong = position.z;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDirection = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
}

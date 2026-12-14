vec3 waveWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
float waveHeight = 0.0;
vec2 waveSlope = vec2(0.0);
for (int index = 0; index < WAVE_COUNT; index++) {
    vec4 wave = uWaves[index];
    float phase = wave.w * dot(wave.xy, waveWorldPosition.xz) - uWaveOmegas[index] * uWaveTime;
    waveHeight += wave.z * sin(phase);
    waveSlope += wave.z * wave.w * cos(phase) * wave.xy;
}
objectNormal = normalize(vec3(-waveSlope.x, 1.0, -waveSlope.y));

import type { Node } from 'three/webgpu';

declare module 'three/src/lights/LightShadow.js' {
    interface LightShadow {
        shadowNode?: Node | null;
    }
}

declare module 'three/src/scenes/Scene.js' {
    interface Scene {
        fogNode?: Node | null;
    }
}

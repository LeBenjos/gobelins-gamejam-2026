import { defineConfig } from 'vite';
import glsl from 'vite-plugin-glsl';

export default defineConfig({
    base: './',
    resolve: {
        tsconfigPaths: true,
    },
    server: {
        host: true,
    },
    build: {
        assetsDir: 'static',
        license: { fileName: 'licenses.md' },
    },
    plugins: [glsl()],
});

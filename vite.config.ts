import { defineConfig } from 'vite';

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
});

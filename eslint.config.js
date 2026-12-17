import eslint from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier/flat';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
    {
        ignores: ['**/dist/**', '**/build/**', '**/node_modules/**', '**/*.min.js', '**/*.js.map'],
    },
    eslint.configs.recommended,
    tseslint.configs.recommendedTypeChecked,
    tseslint.configs.stylisticTypeChecked,
    eslintConfigPrettier,
    {
        languageOptions: {
            parserOptions: {
                projectService: true,
                tsconfigRootDir: import.meta.dirname,
            },
        },
    },
    {
        rules: {
            '@typescript-eslint/explicit-member-accessibility': [
                'error',
                {
                    accessibility: 'explicit',
                    overrides: {
                        constructors: 'no-public',
                    },
                },
            ],
            '@typescript-eslint/member-ordering': 'off',
            '@typescript-eslint/naming-convention': [
                'error',
                {
                    selector: 'variable',
                    modifiers: ['const'],
                    format: ['camelCase', 'UPPER_CASE', 'PascalCase'],
                },
                {
                    selector: 'parameter',
                    format: ['camelCase', 'PascalCase'],
                    leadingUnderscore: 'allow',
                },
                {
                    selector: 'objectLiteralProperty',
                    format: ['camelCase', 'PascalCase', 'UPPER_CASE'],
                },
                {
                    selector: ['method', 'property'],
                    modifiers: ['public'],
                    format: ['camelCase', 'PascalCase'],
                    leadingUnderscore: 'forbid',
                },
                {
                    selector: ['method', 'property'],
                    modifiers: ['private', 'static'],
                    format: ['PascalCase', 'UPPER_CASE'],
                    leadingUnderscore: 'require',
                },
                {
                    selector: ['method', 'property'],
                    modifiers: ['protected', 'static'],
                    format: ['PascalCase', 'UPPER_CASE'],
                    leadingUnderscore: 'require',
                },
                {
                    selector: ['method', 'property'],
                    modifiers: ['private'],
                    format: ['camelCase', 'UPPER_CASE'],
                    leadingUnderscore: 'require',
                },
                {
                    selector: ['method', 'property'],
                    modifiers: ['protected'],
                    format: ['camelCase', 'UPPER_CASE'],
                    leadingUnderscore: 'require',
                },
                {
                    selector: 'typeLike',
                    format: ['PascalCase'],
                },
            ],
            '@typescript-eslint/no-unused-vars': [
                'error',
                {
                    argsIgnorePattern: '^_',
                    varsIgnorePattern: '^_',
                },
            ],

            '@typescript-eslint/no-explicit-any': 'error',
            '@typescript-eslint/no-floating-promises': 'error',
            '@typescript-eslint/no-misused-promises': 'error',
            '@typescript-eslint/await-thenable': 'error',
            '@typescript-eslint/adjacent-overload-signatures': 'error',
            '@typescript-eslint/prefer-nullish-coalescing': ['error', { ignoreIfStatements: true }],
            '@typescript-eslint/require-await': 'error',
            '@typescript-eslint/no-unnecessary-condition': 'error',
            '@typescript-eslint/no-non-null-assertion': 'error',
            '@typescript-eslint/explicit-function-return-type': [
                'error',
                {
                    allowExpressions: false,
                    allowTypedFunctionExpressions: true,
                    allowHigherOrderFunctions: true,
                },
            ],

            'no-restricted-imports': [
                'error',
                {
                    paths: [
                        {
                            name: 'three/addons/Addons.js',
                            message:
                                'Import each addon from its own file (three/addons/<path>.js): this barrel pulls every addon into dev, including a CDN import.',
                        },
                    ],
                    patterns: [
                        {
                            group: ['three/examples/**'],
                            message: 'Use three/addons/<path>.js: same files, official path, and the barrel stays out.',
                        },
                    ],
                },
            ],
        },
    },
    {
        files: ['scripts/**/*.mjs'],
        extends: [tseslint.configs.disableTypeChecked],
        languageOptions: {
            globals: { console: 'readonly', process: 'readonly' },
        },
        rules: {
            '@typescript-eslint/explicit-function-return-type': 'off',
        },
    },
    {
        ignores: ['dist/**', 'node_modules/**', '*.config.js', '*.config.ts', 'public/**'],
    }
);

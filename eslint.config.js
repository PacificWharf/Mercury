import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import tseslint from 'typescript-eslint'

export default defineConfig([
    globalIgnores(['dist/**', 'coverage/**']),
    {
        files: ['src/**/*.ts', 'tests/**/*.ts', '*.config.js'],
        extends: [js.configs.recommended],
        rules: {
            eqeqeq: 'error',
            'no-duplicate-imports': 'error',
            'no-eval': 'error',
            'no-implied-eval': 'error',
            'prefer-const': 'error'
        }
    },
    {
        files: ['src/**/*.ts', 'tests/**/*.ts'],
        extends: [tseslint.configs.recommended]
    }
])

import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['dist/', 'dist-programa/', 'instaladores/', 'node_modules/'] },
  js.configs.recommended,
  ts.configs.recommended,
  reactHooks.configs.flat.recommended,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { varsIgnorePattern: '^_', argsIgnorePattern: '^_' },
      ],
      // Em teste e na leitura do DOM, o "!" documenta o que o código acabou de garantir.
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
);

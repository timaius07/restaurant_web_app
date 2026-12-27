module.exports = {
  root: true,
  env: { browser: true, es2020: true },
  globals: {
    __APP_VERSION__: 'readonly',
    __APP_COMMIT__: 'readonly',
    __APP_BRANCH__: 'readonly',
    __APP_BUILD_TIME__: 'readonly',
  },
  extends: [
    'eslint:recommended',
    'plugin:react/recommended',
    'plugin:react/jsx-runtime',
    'plugin:react-hooks/recommended',
  ],
  ignorePatterns: ['dist', '.eslintrc.cjs'],
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
  settings: { react: { version: '18.2' } },
  plugins: ['react-refresh'],
  rules: {
    'react-refresh/only-export-components': [
      'warn',
      { allowConstantExport: true },
    ],
  },
}

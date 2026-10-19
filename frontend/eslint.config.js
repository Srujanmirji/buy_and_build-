import baseConfig from '@buybuild/config/eslint.base.js';

export default [{ ignores: ['build/**', '.react-router/**', '.vercel/**'] }, ...baseConfig];

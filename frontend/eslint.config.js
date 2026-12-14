import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // Halaman mengambil data dari API di dalam useEffect dan menampilkan
      // status loading. Pola ini sah untuk aplikasi ini, jadi aturan yang
      // melarang setState di effect dimatikan agar tidak menghasilkan error palsu.
      'react-hooks/set-state-in-effect': 'off',
    },
  },
])

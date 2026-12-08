/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base: 배포(GitHub Pages)에서는 하위 경로(예: /team2/app/)에서 열리므로 빌드할 때 BASE_PATH로 넘긴다.
// 지정하지 않으면 '/'라서 개발 서버·미리보기·브라우저 점검(e2e)은 그대로다.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), tailwindcss()],
  test: { environment: 'node' },
})

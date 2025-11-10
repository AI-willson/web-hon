import { defineConfig } from 'vite';

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    port: 3000,
    open: true,
    proxy: {
      // 代理所有以 /api 开头的请求到后端服务器
      '/api': {
        target: 'http://localhost:8080', // 后端服务地址
        changeOrigin: true,
        // 保留 /api 前缀，因为后端路由是 /api/search
        rewrite: (path) => path,
      },
      // 可以添加更多代理规则
      // '/upload': {
      //   target: 'http://localhost:8080',
      //   changeOrigin: true,
      // },
    },
    cors: true,
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    minify: 'terser',
    rollupOptions: {
      output: {
        manualChunks: undefined,
      },
    },
  },
  // 静态资源处理
  publicDir: 'public',
});


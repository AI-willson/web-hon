# 前端项目

基于 Vite 构建的现代前端项目。

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 启动开发服务器

```bash
npm run dev
```

开发服务器将在 `http://localhost:3000` 启动，并自动打开浏览器。

### 3. 构建生产版本

```bash
npm run build
```

构建产物将输出到 `dist` 目录。

### 4. 预览生产构建

```bash
npm run preview
```

## 开发代理配置

项目已配置开发代理，所有以 `/api` 开头的请求会被代理到后端服务器。

### 代理配置说明

在 `vite.config.js` 中配置：

```javascript
proxy: {
  '/api': {
    target: 'http://localhost:8080', // 后端服务地址
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/api/, ''),
  }
}
```

### 使用 API 工具

在代码中使用 `src/utils/api.js` 中的工具函数：

```javascript
import { get, post } from './utils/api.js';

// GET 请求
const data = await get('/api/users');

// POST 请求
const result = await post('/api/users', {
  name: '张三',
  age: 25
});
```

## 项目结构

```
frontend/
├── public/              # 静态资源目录
│   └── video.mp4       # 视频文件
├── src/                # 源代码目录
│   ├── style.css       # 样式文件
│   ├── main.js         # 入口文件
│   └── utils/          # 工具函数
│       └── api.js      # API 请求工具
├── index.html          # HTML 入口文件
├── vite.config.js      # Vite 配置文件
└── package.json        # 项目配置
```

## 功能特性

- Vite 快速开发服务器
- 热模块替换 (HMR)
- 开发代理配置
- 环境变量支持
- 视频背景播放
- 响应式设计
- API 请求工具

## 技术栈

- **Vite** - 下一代前端构建工具
- **原生 JavaScript** - 无需框架，轻量高效
- **CSS3** - 现代样式方案

## 注意事项

1. **视频文件**: 确保视频文件放在 `public` 目录下，路径为 `/video.mp4`
2. **后端服务**: 确保后端服务运行在配置的端口（默认 8080）
3. **CORS**: 如果遇到跨域问题，检查后端 CORS 配置
4. **环境变量**: 所有环境变量必须以 `VITE_` 开头

## 开发命令

- `npm run dev` - 启动开发服务器
- `npm run build` - 构建生产版本
- `npm run preview` - 预览生产构建

## 浏览器支持

- Chrome (最新版)
- Firefox (最新版)
- Safari (最新版)
- Edge (最新版)




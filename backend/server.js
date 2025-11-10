import express from 'express';
import cors from 'cors';
import logger from './src/config/logger.js';
import config, { displayConfigStatus } from './src/config/env.js';
import { initializeDatabase } from './src/config/db.js';
import searchRoutes from './src/routes/searchRoutes.js';
import authRoutes from './src/routes/authRoutes.js';
import chatRoutes from './src/routes/chatRoutes.js';
import { errorHandler, notFoundHandler } from './src/middleware/errorHandler.js';
import newsRoutes from './src/routes/newsRoutes.js';
import quizRoutes from './src/routes/quizRoutes.js';
import { loadKnowledgeBase } from './src/services/knowledgeService.js';

const app = express();
const PORT = config.port;

// 中间件配置
// CORS 配置 - 允许跨域请求
const corsOptions = {
  origin: function (origin, callback) {
    // 开发环境允许所有来源，生产环境可以根据需要限制
    if (config.nodeEnv === 'development' || !origin) {
      callback(null, true);
    } else {
      // 生产环境可以配置允许的来源列表
      callback(null, true);
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};
app.use(cors(corsOptions)); // 允许跨域请求
app.use(express.json()); // 解析 JSON 请求体
app.use(express.urlencoded({ extended: true })); // 解析 URL 编码的请求体

// 请求日志中间件
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.path}`, { ip: req.ip });
  next();
});

// 健康检查接口
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    message: '服务器运行正常',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
});

// API 路由
app.use('/api', searchRoutes);
app.use('/api', chatRoutes);
app.use('/api', newsRoutes);
app.use('/api', quizRoutes);
app.use('/api/auth', authRoutes);

// 404 处理
app.use(notFoundHandler);

// 错误处理
app.use(errorHandler);

async function startServer() {
  try {
    await initializeDatabase();
    await loadKnowledgeBase();
    app.listen(PORT, () => {
      // 显示配置加载状态
      displayConfigStatus();
      
      // 显示服务器信息
      logger.info('');
      logger.info('='.repeat(60));
      logger.info('服务器启动成功');
      logger.info('='.repeat(60));
      logger.info(`   服务地址: http://localhost:${PORT}`);
      logger.info(`   API接口: http://localhost:${PORT}/api`);
      logger.info(`   健康检查: http://localhost:${PORT}/health`);
      logger.info(`   运行环境: ${config.nodeEnv}`);
      logger.info('');
      logger.info('搜索服务优先级:');
      if (config.serpapiKey) {
        logger.info('   1. SerpAPI（已配置，优先使用）');
      }
      logger.info('   2. 百度搜索（网页解析，无需 API Key，备用）');
      logger.info('');
      logger.info('功能状态:');
      logger.info(`   搜索功能: 已启用`);
      logger.info(`   语义相似度: ${config.search.useEmbeddings ? '已启用' : '未启用'}`);
      logger.info(`   视觉检测: ${config.search.useVisualDetection ? '已启用' : '未启用'}`);
      logger.info('='.repeat(60));
      logger.info('');
    });
  } catch (error) {
    logger.error('服务器启动失败:', error);
    process.exit(1);
  }
}

startServer();


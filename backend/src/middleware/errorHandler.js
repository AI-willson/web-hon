import logger from '../config/logger.js';

/**
 * 错误处理中间件
 */
export const errorHandler = (err, req, res, next) => {
  logger.error('请求错误:', {
    error: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
    ip: req.ip,
  });

  // 根据错误类型返回不同的状态码
  const statusCode = err.statusCode || err.status || 500;
  let message = err.message || '服务器内部错误';
  
  // 如果是搜索服务错误，提供更友好的提示
  if (message.includes('搜索服务') || message.includes('搜索失败')) {
    message = `搜索功能暂时不可用：${message}`;
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === 'development' && { 
      stack: err.stack,
      path: req.path,
      method: req.method,
    }),
  });
};

/**
 * 404处理中间件
 */
export const notFoundHandler = (req, res) => {
  res.status(404).json({
    success: false,
    message: '接口不存在',
    path: req.path,
  });
};


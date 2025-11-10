import rateLimit from 'express-rate-limit';
import config from '../config/env.js';
import logger from '../config/logger.js';

/**
 * 创建速率限制中间件
 */
export const createRateLimiter = () => {
  return rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.max,
    message: {
      success: false,
      message: '请求过于频繁，请稍后再试',
    },
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      logger.warn(`速率限制触发: ${req.ip} - ${req.path}`);
      res.status(429).json({
        success: false,
        message: '请求过于频繁，请稍后再试',
      });
    },
  });
};

export default createRateLimiter();






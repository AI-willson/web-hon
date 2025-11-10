import express from 'express';
import searchController from '../controllers/searchController.js';
import rateLimiter from '../middleware/rateLimiter.js';

const router = express.Router();

// 搜索接口 - 应用速率限制
router.post('/search', rateLimiter, (req, res, next) => {
  searchController.search(req, res, next);
});

router.post('/ai-answer', rateLimiter, (req, res, next) => {
  searchController.aiAnswer(req, res, next);
});

export default router;




import { Router } from 'express';
import path from 'path';
import fs from 'fs/promises';
import fsSync from 'fs';

const router = Router();

const candidateRoots = [
  path.resolve(process.cwd(), '..', 'frontend', 'public', 'news'),
  path.resolve(process.cwd(), 'frontend', 'public', 'news'),
];

const newsRoot = candidateRoots.find((candidate) => fsSync.existsSync(candidate)) ?? candidateRoots[0];

const normalizePath = (inputPath) => {
  const cleaned = inputPath.replace(/\\/g, '/').replace(/^\/+/, '');
  return cleaned;
};

router.get('/news/video', async (req, res, next) => {
  try {
    const { file } = req.query;
    if (!file) {
      return res.status(400).json({
        success: false,
        message: '缺少文件参数',
      });
    }

    const cleanedRelativePath = normalizePath(decodeURIComponent(file));
    const candidatePath = path.resolve(newsRoot, cleanedRelativePath);

    if (!candidatePath.startsWith(newsRoot)) {
      return res.status(400).json({
        success: false,
        message: '非法路径',
      });
    }

    await fs.access(candidatePath);

    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.contentType('video/mp4');
    return res.sendFile(candidatePath);
  } catch (error) {
    if (error.code === 'ENOENT') {
      return res.status(404).json({
        success: false,
        message: '视频不存在',
      });
    }
    return next(error);
  }
});

export default router;


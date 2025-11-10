import puppeteer from 'puppeteer';
import sharp from 'sharp';
import logger from '../config/logger.js';
import config from '../config/env.js';

/**
 * 视觉检测服务 - 检测网页红色占比
 */
class VisualDetectionService {
  constructor() {
    this.enabled = config.search.useVisualDetection;
    this.browser = null;
  }

  /**
   * 初始化浏览器
   */
  async initBrowser() {
    if (!this.browser) {
      this.browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });
    }
    return this.browser;
  }

  /**
   * 关闭浏览器
   */
  async closeBrowser() {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  /**
   * 检测图片中的红色占比
   */
  async detectRedPercentage(imageBuffer) {
    try {
      const { data, info } = await sharp(imageBuffer)
        .raw()
        .toBuffer({ resolveWithObject: true });

      let redPixels = 0;
      let totalPixels = 0;

      // 定义红色范围（RGB）
      const isRed = (r, g, b) => {
        // 红色判断：R值高，且R > G 和 R > B
        return r > 150 && r > g * 1.2 && r > b * 1.2;
      };

      for (let i = 0; i < data.length; i += info.channels) {
        const r = data[i];
        const g = data[i + 1] || 0;
        const b = data[i + 2] || 0;

        totalPixels++;
        if (isRed(r, g, b)) {
          redPixels++;
        }
      }

      return totalPixels > 0 ? redPixels / totalPixels : 0;
    } catch (error) {
      logger.error('红色检测失败:', error.message);
      return 0;
    }
  }

  /**
   * 获取网页截图并计算红色分数
   */
  async getVisualScore(url) {
    if (!this.enabled) {
      return { score: 0.5, redPercentage: 0, reason: '视觉检测未启用' };
    }

    try {
      const browser = await this.initBrowser();
      const page = await browser.newPage();

      // 设置超时
      await page.setDefaultNavigationTimeout(10000);
      
      // 访问页面
      await page.goto(url, { waitUntil: 'networkidle2', timeout: 10000 });
      
      // 等待页面加载
      await page.waitForTimeout(2000);

      // 截图
      const screenshot = await page.screenshot({
        type: 'png',
        fullPage: false, // 只截取视口
      });

      await page.close();

      // 分析红色占比
      const redPercentage = await this.detectRedPercentage(screenshot);

      // 计算视觉分数（0-1）
      const score = Math.min(1, redPercentage * 2); // 红色占比越高分数越高

      return {
        score,
        redPercentage,
        reason: `红色占比: ${(redPercentage * 100).toFixed(2)}%`,
      };
    } catch (error) {
      logger.error(`视觉检测失败 [${url}]:`, error.message);
      return {
        score: 0,
        redPercentage: 0,
        reason: `检测失败: ${error.message}`,
      };
    }
  }

  /**
   * 批量检测多个URL
   */
  async getVisualScores(urls) {
    if (!this.enabled) {
      return urls.map(() => ({ score: 0.5, redPercentage: 0, reason: '未启用' }));
    }

    const results = [];
    for (const url of urls) {
      try {
        const result = await this.getVisualScore(url);
        results.push(result);
        // 添加延迟避免过快请求
        await new Promise(resolve => setTimeout(resolve, 1000));
      } catch (error) {
        results.push({
          score: 0,
          redPercentage: 0,
          reason: error.message,
        });
      }
    }

    return results;
  }
}

const visualService = new VisualDetectionService();

// 优雅关闭
process.on('SIGTERM', async () => {
  await visualService.closeBrowser();
});

process.on('SIGINT', async () => {
  await visualService.closeBrowser();
  process.exit(0);
});

export default visualService;






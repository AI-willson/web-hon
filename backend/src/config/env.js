import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import logger from './logger.js';

// 获取当前文件所在目录
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// 明确指定.env文件路径（相对于config目录的上级目录，即backend根目录）
const envPath = join(__dirname, '..', '.env');
const result = dotenv.config({ path: envPath });

if (result.error) {
  logger.warn(`无法加载.env文件: ${result.error.message}`);
  logger.warn(`尝试加载路径: ${envPath}`);
} else {
  logger.info(`成功加载 .env 文件: ${envPath}`);
}

// 验证必需的环境变量
const requiredEnvVars = [
  'DEEPSEEK_API_KEY',
  'DATABASE_URL',
  'JWT_SECRET',
];

const config = {
  port: parseInt(process.env.PORT || '8080'),
  nodeEnv: process.env.NODE_ENV || 'development',
  
  // API Keys - 搜索服务（至少配置一个）
  baiduApiKey: process.env.BAIDU_API_KEY || '',
  baiduSecretKey: process.env.BAIDU_SECRET_KEY || '',
  serpapiKey: process.env.SERPAPI_KEY || '',
  
  // AI 服务
  deepseekApiKey: process.env.DEEPSEEK_API_KEY?.trim() || '',
  openaiApiKey: process.env.OPENAI_API_KEY?.trim() || '',
  
  // Redis配置
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  
  // 数据库配置
  database: {
    url: process.env.DATABASE_URL?.trim() || '',
    ssl: process.env.DATABASE_SSL === 'true',
    maxConnections: parseInt(process.env.DATABASE_MAX_CONNECTIONS || '10'),
  },
  
  // 认证配置
  auth: {
    jwtSecret: process.env.JWT_SECRET?.trim() || '',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    bcryptSaltRounds: parseInt(process.env.BCRYPT_SALT_ROUNDS || '10'),
  },
  
  // 速率限制配置
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000'), // 1分钟
    max: parseInt(process.env.RATE_LIMIT_MAX || '10'), // 最多10次请求
  },
  
  // 搜索配置
  search: {
    maxResults: parseInt(process.env.MAX_SEARCH_RESULTS || '20'),
    useEmbeddings: process.env.USE_EMBEDDINGS === 'true',
    useVisualDetection: process.env.USE_VISUAL_DETECTION === 'true',
  },
  
  // 权重配置
  weights: {
    sourceCredibility: parseFloat(process.env.WEIGHT_SOURCE_CREDIBILITY || '0.2'),
    semanticSimilarity: parseFloat(process.env.WEIGHT_SEMANTIC_SIMILARITY || '0.3'),
    deepseekClassification: parseFloat(process.env.WEIGHT_DEEPSEEK_CLASS || '0.3'),
    visualScore: parseFloat(process.env.WEIGHT_VISUAL_SCORE || '0.2'),
  },
};

/**
 * 显示配置加载情况（用于调试）
 */
export function displayConfigStatus() {
  logger.info('');
  logger.info('='.repeat(60));
  logger.info('配置加载状态');
  logger.info('='.repeat(60));
  
  // 服务器配置
  logger.info('');
  logger.info('服务器配置:');
  logger.info(`   端口: ${config.port}`);
  logger.info(`   环境: ${config.nodeEnv}`);
  logger.info(`   数据库连接: ${config.database.url ? '已配置' : '未配置'}`);
  
  // 必需配置检查
  logger.info('');
  logger.info('必需配置:');
  const envVarMap = {
    'DEEPSEEK_API_KEY': 'deepseekApiKey',
    'DATABASE_URL': ['database', 'url'],
    'JWT_SECRET': ['auth', 'jwtSecret'],
  };
  
  const missingVars = requiredEnvVars.filter(key => {
    const mapEntry = envVarMap[key];
    if (Array.isArray(mapEntry)) {
      return !config[mapEntry[0]]?.[mapEntry[1]];
    }
    const configKey = mapEntry || key.toLowerCase().replace(/bing_|baidu_|deepseek_|openai_|serpapi_/, '').replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
    return !config[configKey] || config[configKey] === '';
  });
  
  requiredEnvVars.forEach(key => {
    const mapEntry = envVarMap[key];
    let value;
    if (Array.isArray(mapEntry)) {
      value = config[mapEntry[0]]?.[mapEntry[1]];
    } else {
      const configKey = mapEntry || key.toLowerCase().replace(/bing_|baidu_|deepseek_|openai_|serpapi_/, '').replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
      value = config[configKey];
    }
    const status = value ? '已配置' : '未配置';
    const displayValue = value ? `（长度: ${value.length}）` : '';
    logger.info(`   ${key}: ${status} ${displayValue}`);
  });
  
  // 搜索服务配置
  logger.info('');
  logger.info('搜索服务配置（优先级：SerpAPI > 百度）:');
  
  // 百度搜索（总是可用，因为可以使用网页解析）
  const baiduAvailable = true; // 百度搜索总是可用（使用网页解析）
  const baiduApiMode = config.baiduApiKey && config.baiduSecretKey;
  logger.info(`   百度搜索: ${baiduAvailable ? '可用' : '不可用'}`);
  if (baiduApiMode) {
    logger.info(`     - 模式: 官方API（已配置 API Key）`);
  } else {
    logger.info(`     - 模式: 网页解析（无需 API Key）`);
  }
  
  // SerpAPI
  const serpapiAvailable = !!config.serpapiKey;
  logger.info(`   SerpAPI: ${serpapiAvailable ? '已配置' : '未配置'}`);
  if (serpapiAvailable) {
    logger.info(`     - API Key: 已设置（长度: ${config.serpapiKey.length}）`);
  }
  
  // 检查是否有可用的搜索服务
  const hasSearchService = baiduAvailable || serpapiAvailable;
  if (!hasSearchService) {
    logger.warn('   警告: 未配置任何搜索服务');
  } else {
    logger.info(`   至少有一个搜索服务可用`);
  }
  
  // AI 服务配置
  logger.info('');
  logger.info('AI 服务配置:');
  logger.info(`   DeepSeek: ${config.deepseekApiKey ? '已配置' : '未配置'}${config.deepseekApiKey ? `（长度: ${config.deepseekApiKey.length}）` : ''}`);
  logger.info(`   OpenAI: ${config.openaiApiKey ? '已配置' : '未配置'}${config.openaiApiKey ? `（长度: ${config.openaiApiKey.length}）` : ''}`);
  
  // 功能开关
  logger.info('');
  logger.info('功能开关:');
  logger.info(`   语义相似度计算: ${config.search.useEmbeddings ? '已启用' : '未启用'}${config.search.useEmbeddings && !config.openaiApiKey ? '（需要 OPENAI_API_KEY）' : ''}`);
  logger.info(`   视觉检测: ${config.search.useVisualDetection ? '已启用' : '未启用'}`);

  // 认证配置
  logger.info('');
  logger.info('认证配置:');
  logger.info(`   JWT Secret: ${config.auth.jwtSecret ? '已配置' : '未配置'}`);
  logger.info(`   Token 有效期: ${config.auth.jwtExpiresIn}`);
  logger.info(`   Bcrypt 盐轮数: ${config.auth.bcryptSaltRounds}`);
  
  // 搜索参数
  logger.info('');
  logger.info('搜索参数:');
  logger.info(`   最大结果数: ${config.search.maxResults}`);
  logger.info(`   速率限制: ${config.rateLimit.max} 次/${config.rateLimit.windowMs / 1000}秒`);
  
  // 权重配置
  logger.info('');
  logger.info('评分权重:');
  const totalWeight = Object.values(config.weights).reduce((sum, w) => sum + w, 0);
  logger.info(`   来源信誉: ${config.weights.sourceCredibility}`);
  logger.info(`   语义相似度: ${config.weights.semanticSimilarity}`);
  logger.info(`   DeepSeek分类: ${config.weights.deepseekClassification}`);
  logger.info(`   视觉分数: ${config.weights.visualScore}`);
  logger.info(`   总权重: ${totalWeight.toFixed(2)}${Math.abs(totalWeight - 1.0) > 0.01 ? '（建议总和为 1.0）' : ''}`);
  
  // Redis配置
  logger.info('');
  logger.info('Redis 配置:');
  logger.info(`   Redis URL: ${config.redisUrl}`);
  
  // 错误和警告汇总
  logger.info('');
  logger.info('配置检查:');
  if (missingVars.length > 0) {
    logger.error(`   缺少必需配置: ${missingVars.join(', ')}`);
    logger.error(`   某些功能可能无法正常工作`);
  } else {
    logger.info(`   所有必需配置已设置`);
  }
  
  if (!hasSearchService) {
    logger.warn(`   未配置任何搜索服务，搜索功能将无法使用`);
  }
  
  if (config.search.useEmbeddings && !config.openaiApiKey) {
    logger.warn(`   已启用语义相似度计算，但未配置 OPENAI_API_KEY`);
  }
  
  logger.info('='.repeat(60));
  logger.info('');
}

// 验证必需的环境变量
const envVarMap = {
  'DEEPSEEK_API_KEY': 'deepseekApiKey',
};

const missingVars = requiredEnvVars.filter(key => {
  const configKey = envVarMap[key] || key.toLowerCase().replace(/bing_|baidu_|deepseek_|openai_|serpapi_/, '').replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
  return !config[configKey] || config[configKey] === '';
});

if (missingVars.length > 0) {
  logger.warn(`缺少以下环境变量: ${missingVars.join(', ')}`);
  logger.warn('某些功能可能无法正常工作');
  
  // 调试信息：显示实际配置值（隐藏敏感信息）
  missingVars.forEach(key => {
    const mapEntry = envVarMap[key];
    let value;
    let configKey;
    if (Array.isArray(mapEntry)) {
      configKey = `${mapEntry[0]}.${mapEntry[1]}`;
      value = config[mapEntry[0]]?.[mapEntry[1]];
    } else {
      configKey = mapEntry || key.toLowerCase().replace(/bing_|baidu_|deepseek_|openai_|serpapi_/, '').replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
      value = config[configKey];
    }
    logger.debug(`环境变量 ${key} 对应的配置键: ${configKey}, 值: ${value ? '已设置（长度: ' + value.length + '）' : '未设置'}`);
  });
}

// 检查搜索服务配置
// 注意：百度搜索即使没有API Key也可以使用（网页解析），所以实际上总是可用的
const hasSearchService = (config.baiduApiKey && config.baiduSecretKey) || config.serpapiKey;
if (!hasSearchService) {
  logger.info('提示: 未配置搜索服务API Key，将使用百度搜索的网页解析方式（无需API Key）');
}

export default config;


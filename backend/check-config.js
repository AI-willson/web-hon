/**
 * 配置检查脚本
 * 用于诊断环境变量配置问题
 */
import dotenv from 'dotenv';
import config from './src/config/env.js';

dotenv.config();

console.log('\n=== 配置检查 ===\n');

console.log('环境变量状态:');
console.log(`PORT: ${config.port}`);
console.log(`NODE_ENV: ${config.nodeEnv}`);
console.log('');

console.log('API Key 状态:');
console.log(`DEEPSEEK_API_KEY: ${config.deepseekApiKey ? '已配置' : '未配置'}`);
console.log(`BING_API_KEY: ${config.bingApiKey ? '已配置' : '未配置（可选）'}`);
console.log(`BAIDU_API_KEY: ${config.baiduApiKey ? '已配置' : '未配置（可选）'}`);
console.log(`SERPAPI_KEY: ${config.serpapiKey ? '已配置' : '未配置（可选）'}`);
console.log(`OPENAI_API_KEY: ${config.openaiApiKey ? '已配置' : '未配置（可选）'}`);
console.log('');

console.log('搜索服务状态:');
const hasSearchService = config.bingApiKey || (config.baiduApiKey && config.baiduSecretKey) || config.serpapiKey;
console.log(`搜索服务: ${hasSearchService ? '已配置' : '未配置（将使用百度网页解析）'}`);
console.log('');

console.log('功能配置:');
console.log(`最大搜索结果: ${config.search.maxResults}`);
console.log(`Embeddings: ${config.search.useEmbeddings ? '启用' : '禁用'}`);
console.log(`视觉检测: ${config.search.useVisualDetection ? '启用' : '禁用'}`);
console.log('');

console.log('权重配置:');
console.log(`来源信誉: ${config.weights.sourceCredibility}`);
console.log(`语义相似度: ${config.weights.semanticSimilarity}`);
console.log(`DeepSeek分类: ${config.weights.deepseekClassification}`);
console.log(`视觉分数: ${config.weights.visualScore}`);
console.log(`总权重: ${(config.weights.sourceCredibility + config.weights.semanticSimilarity + config.weights.deepseekClassification + config.weights.visualScore).toFixed(2)}`);
console.log('');

// 检查问题
const issues = [];
if (!config.deepseekApiKey) {
  issues.push('DEEPSEEK_API_KEY 未配置（必需）');
}
if (!hasSearchService) {
  issues.push('未配置任何搜索API Key（将使用百度网页解析，可能不稳定）');
}

if (issues.length > 0) {
  console.log('发现的问题:');
  issues.forEach(issue => console.log(`  ${issue}`));
  console.log('');
} else {
  console.log('配置检查通过！\n');
}

console.log('提示:');
console.log('  1. 百度搜索不需要API Key（使用网页解析）');
console.log('  2. 如果百度搜索失败，可以配置Bing或SerpAPI');
console.log('  3. DeepSeek API Key用于主题分类（必需）');
console.log('');




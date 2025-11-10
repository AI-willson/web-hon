/**
 * API 请求工具
 * 使用 Vite 的环境变量和代理配置
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';
const API_PREFIX = import.meta.env.VITE_API_PREFIX || '/api';

/**
 * 通用请求函数
 * @param {string} url - 请求路径
 * @param {object} options - 请求选项
 * @returns {Promise} 返回 Promise
 */
async function request(url, options = {}) {
  const {
    method = 'GET',
    data = null,
    headers = {},
    ...restOptions
  } = options;

  // 构建完整 URL
  let fullUrl;
  if (url.startsWith('http://') || url.startsWith('https://')) {
    // 绝对 URL，直接使用
    fullUrl = url;
  } else if (API_BASE_URL) {
    // 如果配置了 BASE_URL，使用完整路径
    const baseUrl = API_BASE_URL.endsWith('/') ? API_BASE_URL.slice(0, -1) : API_BASE_URL;
    const path = url.startsWith('/') ? url : `/${url}`;
    fullUrl = `${baseUrl}${path.startsWith('/api') ? path : `${API_PREFIX}${path}`}`;
  } else if (url.startsWith('/api')) {
    // 如果已经包含 /api，直接使用（开发环境通过Vite代理）
    fullUrl = url;
  } else {
    // 否则添加 API_PREFIX（开发环境通过Vite代理）
    fullUrl = `${API_PREFIX}${url.startsWith('/') ? url : `/${url}`}`;
  }

  // 默认de请求头
  const defaultHeaders = {
    'Content-Type': 'application/json',
    ...headers,
  };

  // 请求配置
  const config = {
    method,
    headers: defaultHeaders,
    ...restOptions,
  };

  // 添加请求体
  if (data && method !== 'GET') {
    if (data instanceof FormData) {
      // FormData 时，删除 Content-Type，让浏览器自动设置
      delete config.headers['Content-Type'];
      config.body = data;
    } else {
      config.body = JSON.stringify(data);
    }
  }

  // 添加请求日志（开发环境
  if (import.meta.env.DEV) {
    console.log(`[API] ${method} ${fullUrl}`, data ? { data } : '');
  }

  try {
    const response = await fetch(fullUrl, config);
    
    // 添加响应日志（开发环境
    if (import.meta.env.DEV) {
      console.log(`[API] 响应状态: ${response.status} ${response.statusText}`);
    }
    
    // 检查响应状态
    if (!response.ok) {
      // 尝试解析错误响应
      // 重要：Response body 只能读取一次，所以先克隆或根据 content-type 决定读取方式
      let errorMessage = `HTTP错误! 状态码: ${response.status}`;
      
      try {
        // 检查 content-type，决定如何读取
        const contentType = response.headers.get('content-type');
        
        if (contentType && contentType.includes('application/json')) {
          // 如果是 JSON，直接读取 JSON
          const errorData = await response.json();
          if (errorData.message) {
            errorMessage = errorData.message;
          } else if (typeof errorData === 'string') {
            errorMessage = errorData;
          }
        } else {
          // 如果不是 JSON，读取文本
          const errorText = await response.text();
          if (errorText) {
            errorMessage = errorText;
          }
        }
      } catch (e) {
        // 如果读取失败，使用默认错误信息
        console.warn('[API] 无法解析错误响应:', e);
      }
      
      const error = new Error(errorMessage);
      error.status = response.status;
      throw error;
    }

    // 尝试解析 JSON，如果失败则返回文本
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      const jsonData = await response.json();
      
      // 添加响应数据日志（开发环境）
      if (import.meta.env.DEV) {
        console.log(`[API] 响应数据:`, jsonData);
      }
      
      return jsonData;
    } else {
      const textData = await response.text();
      
      // 添加响应数据日志（开发环境）
      if (import.meta.env.DEV) {
        console.log(`[API] 响应文本:`, textData);
      }
      
      return textData;
    }
  } catch (error) {
    // 改进错误处理
    console.error('[API] 请求错误:', {
      url: fullUrl,
      method,
      error: error.message,
      status: error.status,
    });
    
    // 处理特定的错误类型
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      throw new Error('无法连接到服务器，请检查：1) 后端服务是否运行；2) 网络连接是否正常；3) 代理配置是否正确');
    }
    
    // 如果是 Response body 已被读取的错误，提供更友好的提示
    if (error.message.includes('body stream already read')) {
      console.error('[API] Response body 已被读取，这可能是代码错误');
      throw new Error('响应解析错误，请稍后重试');
    }
    
    throw error;
  }
}

/**
 * GET 请求
 */
export function get(url, options = {}) {
  return request(url, { ...options, method: 'GET' });
}

/**
 * POST 请求
 */
export function post(url, data, options = {}) {
  return request(url, { ...options, method: 'POST', data });
}

/**
 * PUT 请求
 */
export function put(url, data, options = {}) {
  return request(url, { ...options, method: 'PUT', data });
}

/**
 * DELETE 请求
 */
export function del(url, options = {}) {
  return request(url, { ...options, method: 'DELETE' });
}

/**
 * PATCH 请求
 */
export function patch(url, data, options = {}) {
  return request(url, { ...options, method: 'PATCH', data });
}

// 默认导出
export default {
  get,
  post,
  put,
  delete: del,
  patch,
  request,
};

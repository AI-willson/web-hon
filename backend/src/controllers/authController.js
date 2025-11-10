import { createUser, verifyUserCredentials, generateAuthToken, findUserByEmail } from '../services/userService.js';
import logger from '../config/logger.js';

function validateEmail(email) {
  return /^[\w-.]+@[\w-]+\.[A-Za-z]{2,}$/.test(email);
}

class AuthController {
  async register(req, res, next) {
    try {
      const { email, password, displayName } = req.body;

      if (!email || !password) {
        return res.status(400).json({
          success: false,
          message: '邮箱和密码为必填项',
        });
      }

      if (!validateEmail(email)) {
        return res.status(400).json({
          success: false,
          message: '邮箱格式不正确',
        });
      }

      if (password.length < 6) {
        return res.status(400).json({
          success: false,
          message: '密码长度至少为6位',
        });
      }

      const user = await createUser({ email, password, displayName });
      const token = generateAuthToken(user);

      return res.status(201).json({
        success: true,
        data: {
          token,
          user: {
            id: user.id,
            email: user.email,
            displayName: user.display_name,
            createdAt: user.created_at,
          },
        },
      });
    } catch (error) {
      if (error.code === 'USER_EXISTS') {
        return res.status(409).json({
          success: false,
          message: '该邮箱已注册，请直接登录',
        });
      }

      logger.error('用户注册失败:', error);
      next(error);
    }
  }

  async login(req, res, next) {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({
          success: false,
          message: '邮箱和密码为必填项',
        });
      }

      const user = await verifyUserCredentials(email, password);
      if (!user) {
        return res.status(401).json({
          success: false,
          message: '邮箱或密码错误',
        });
      }

      const token = generateAuthToken(user);

      return res.json({
        success: true,
        data: {
          token,
          user: {
            id: user.id,
            email: user.email,
            displayName: user.display_name,
            createdAt: user.created_at,
          },
        },
      });
    } catch (error) {
      logger.error('用户登录失败:', error);
      next(error);
    }
  }

  async profile(req, res, next) {
    try {
      const { email } = req.user;
      const user = await findUserByEmail(email);

      if (!user) {
        return res.status(404).json({
          success: false,
          message: '用户不存在',
        });
      }

      res.json({
        success: true,
        data: {
          id: user.id,
          email: user.email,
          displayName: user.display_name,
          createdAt: user.created_at,
        },
      });
    } catch (error) {
      logger.error('获取用户信息失败:', error);
      next(error);
    }
  }
}

export default new AuthController();




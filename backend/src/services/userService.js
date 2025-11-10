import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import config from '../config/env.js';
import { query } from '../config/db.js';
import logger from '../config/logger.js';

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

export async function findUserByEmail(email) {
  const normalizedEmail = normalizeEmail(email);
  const result = await query('SELECT * FROM users WHERE email = $1 LIMIT 1', [normalizedEmail]);
  return result.rows[0] || null;
}

export async function createUser({ email, password, displayName }) {
  const normalizedEmail = normalizeEmail(email);

  const existing = await findUserByEmail(normalizedEmail);
  if (existing) {
    const error = new Error('邮箱已被注册');
    error.code = 'USER_EXISTS';
    throw error;
  }

  const saltRounds = Number.isFinite(config.auth.bcryptSaltRounds) ? config.auth.bcryptSaltRounds : 10;
  const passwordHash = await bcrypt.hash(password, saltRounds);

  const result = await query(
    `INSERT INTO users (email, password_hash, display_name)
     VALUES ($1, $2, $3)
     RETURNING id, email, display_name, created_at, updated_at`,
    [normalizedEmail, passwordHash, displayName || null],
  );

  const user = result.rows[0];
  logger.info(`用户注册成功: ${user.email}`);
  return user;
}

export async function verifyUserCredentials(email, password) {
  const user = await findUserByEmail(email);
  if (!user) {
    return null;
  }

  const match = await bcrypt.compare(password, user.password_hash);
  if (!match) {
    return null;
  }

  return user;
}

export function generateAuthToken(user) {
  if (!config.auth.jwtSecret) {
    throw new Error('JWT Secret 未配置');
  }

  const payload = {
    sub: user.id,
    email: user.email,
  };

  return jwt.sign(payload, config.auth.jwtSecret, {
    expiresIn: config.auth.jwtExpiresIn,
  });
}

export default {
  createUser,
  findUserByEmail,
  verifyUserCredentials,
  generateAuthToken,
};




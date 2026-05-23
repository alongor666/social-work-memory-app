import type { NextFunction, Request, Response } from 'express';
import { AppError } from './errors.js';

export function createAdminAuth(adminToken: string | undefined) {
  return function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
    if (!adminToken || req.get('x-social-work-admin-token') !== adminToken) {
      next(new AppError(403, '无权访问用户管理'));
      return;
    }
    next();
  };
}

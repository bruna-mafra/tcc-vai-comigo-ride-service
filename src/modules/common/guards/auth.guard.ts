// src/modules/common/guards/auth.guard.ts
import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';

export interface AuthenticatedRequest extends Request {
  userId: string;
  userRoles: string[];
}

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = request.headers['x-user-id'] as string;
    const userRoles = (request.headers['x-user-roles'] as string)?.split(',') || [];

    if (!userId) {
      throw new UnauthorizedException('User ID not provided');
    }

    request.userId = userId;
    request.userRoles = userRoles;
    return true;
  }
}

@Injectable()
export class RoleGuard implements CanActivate {
  constructor(private allowedRoles: string[]) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userRoles = request.userRoles || [];

    return this.allowedRoles.some((role) => userRoles.includes(role));
  }
}

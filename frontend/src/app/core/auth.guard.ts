import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthApiService, dashboardPathForRole, UserRole } from './auth-api.service';

export const dashboardRoleGuard: CanActivateFn = async (route) => {
  const auth = inject(AuthApiService);
  const router = inject(Router);
  const user = auth.currentUser() ?? (await auth.refreshSession());
  if (!user) return router.createUrlTree(['/']);

  const allowedRole = route.data['role'];
  const role: UserRole | null =
    allowedRole === 'candidate' || allowedRole === 'recruiter' || allowedRole === 'admin' || allowedRole === 'interviewer'
      ? allowedRole
      : null;
  if (role !== user.role) {
    return router.createUrlTree([dashboardPathForRole(user.role)]);
  }
  return true;
};

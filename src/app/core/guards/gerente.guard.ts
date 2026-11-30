import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { RolesService } from '../services/roles.service';

/**
 * ¿Qué hace?: Valida de forma asíncrona si el usuario autenticado tiene habilitado el acceso al panel de administración según la configuración de roles.
 * ¿Qué necesita y qué devuelve?: Espera `AuthService.ensureSessionLoaded()` y `RolesService.cargarRoles()` si aún no cargaron; devuelve `true` si `tieneAccesoAlPanelAdmin` es válido o `UrlTree` a `'/'`.
 * ¿Para qué nos sirve?: Controlar la entrada al módulo `/admin` permitiendo acceder a administradores, gerentes y roles personalizados con permisos administrativos.
 */
export const gerenteGuard: CanMatchFn = async () => {
  const authService = inject(AuthService);
  const rolesService = inject(RolesService);
  const router = inject(Router);

  const user = await authService.ensureSessionLoaded();
  if (!rolesService.cargado()) {
    await rolesService.cargarRoles();
  }

  if (user && rolesService.tieneAccesoAlPanelAdmin(user.role)) {
    return true;
  }

  return router.createUrlTree(['/']);
};

import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/**
 * ¿Qué hace?: Evalúa de forma asíncrona si el usuario autenticado posee exactamente el rol `'admin'` antes de permitir la coincidencia con la ruta protegida.
 * ¿Qué necesita y qué devuelve?: Consulta `AuthService.ensureSessionLoaded()` y `Router`; devuelve una promesa con `true` si es administrador o un `UrlTree` hacia `'/'`.
 * ¿Para qué nos sirve?: Restringir el acceso a rutas exclusivas de administración total y redirigir al inicio si el usuario no cumple el rol requerido.
 */
export const adminGuard: CanMatchFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const user = await authService.ensureSessionLoaded();
  if (user && user.role === 'admin') {
    return true;
  }

  return router.createUrlTree(['/']);
};

import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/**
 * ¿Qué hace?: Verifica de manera síncrona si existe un usuario activo en el signal `usuarioActual` para autorizar el ingreso a una ruta.
 * ¿Qué necesita y qué devuelve?: Lee `AuthService.usuarioActual()` y usa `Router`; devuelve `true` si hay sesión iniciada o un `UrlTree` hacia `'/login'`.
 * ¿Para qué nos sirve?: Proteger vistas privadas como reservas, perfil, propuestas o escáner evitando el acceso de usuarios sin autenticar.
 */
export const authGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);
  
  if (authService.usuarioActual()) {
    return true;
  }
  
  return router.createUrlTree(['/login']);
};

import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { RolesService } from '../services/roles.service';
import { SeccionAdmin } from '../../models/rol.interface';

/**
 * ¿Qué hace?: Crea un guard `CanMatchFn` parametrizado que comprueba si el rol del usuario tiene permiso sobre una sección administrativa concreta.
 * ¿Qué necesita y qué devuelve?: Recibe `seccion: SeccionAdmin`; devuelve una función asíncrona que retorna `true`, `UrlTree` a `'/login'`, a la primera ruta permitida bajo `/admin` o a `'/'`.
 * ¿Para qué nos sirve?: Aplicar autorización granular por módulo dentro del panel administrativo y redirigir automáticamente hacia una sección autorizada si falta el permiso.
 */
export function permisoGuard(seccion: SeccionAdmin): CanMatchFn {
  return async () => {
    const authService = inject(AuthService);
    const rolesService = inject(RolesService);
    const router = inject(Router);

    const user = await authService.ensureSessionLoaded();
    if (!user) {
      return router.createUrlTree(['/login']);
    }

    if (!rolesService.cargado()) {
      await rolesService.cargarRoles();
    }

    if (rolesService.tienePermiso(user.role, seccion)) {
      return true;
    }

    const rutaAlternativa = rolesService.obtenerPrimeraRutaPermitida(user.role);
    if (rutaAlternativa && rutaAlternativa !== seccion) {
      const cleanSegment = rutaAlternativa.replace(/^\/admin\//, '');
      return router.createUrlTree(['/admin', cleanSegment]);
    }

    return router.createUrlTree(['/']);
  };
}

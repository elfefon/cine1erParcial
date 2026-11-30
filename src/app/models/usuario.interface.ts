/**
 * ¿Qué hace?: Define los cuatro nombres de rol base predefinidos dentro de la plataforma del cine.
 * ¿Qué necesita y qué devuelve?: Limita el tipo a `'admin' | 'cliente' | 'gerente' | 'empleado'` durante la verificación estática de TypeScript.
 * ¿Para qué nos sirve?: Estandarizar los roles base del sistema permitiendo además convivir con nombres de roles personalizados en `Usuario`.
 */
export type RolBase = 'admin' | 'cliente' | 'gerente' | 'empleado';

/**
 * ¿Qué hace?: Modela el perfil completo de un usuario autenticado, incluyendo su rol, puntos acumulados, saldo de crédito y permisos.
 * ¿Qué necesita y qué devuelve?: Requiere `id`, `email`, `role` y `nombre`, con propiedades opcionales para fidelización y perfil; solo contrato de tipos.
 * ¿Para qué nos sirve?: Tipar la sesión en `AuthService`, las consultas a la tabla `profiles` de Supabase y los datos mostrados en el perfil del usuario.
 */
export interface Usuario {
  id: string;
  email: string;
  role: RolBase | string;
  nombre: string;
  puntos?: number;
  credito_saldo?: number;
  fecha_nacimiento?: string;
  permisos?: string[];
}

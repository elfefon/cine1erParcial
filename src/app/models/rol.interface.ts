/**
 * ¿Qué hace?: Enumera mediante unión literal los identificadores válidos de las secciones protegidas del panel administrativo.
 * ¿Qué necesita y qué devuelve?: Restringe el tipo a `'reportes' | 'peliculas' | 'combos' | 'salas' | 'cupones' | 'historial' | 'roles'` en tiempo de compilación.
 * ¿Para qué nos sirve?: Asegurar que rutas, guards (`permisoGuard`) y configuraciones de roles usen únicamente claves de sección válidas.
 */
export type SeccionAdmin =
  | 'reportes'
  | 'peliculas'
  | 'combos'
  | 'salas'
  | 'cupones'
  | 'historial'
  | 'roles';

/**
 * ¿Qué hace?: Define la estructura de un rol del sistema o personalizado junto con el arreglo de permisos administrativos asignados.
 * ¿Qué necesita y qué devuelve?: Exige `nombre`, `descripcion` y `permisos: SeccionAdmin[]`, además de metadatos opcionales (`id`, `es_sistema`, `created_at`); solo tipado.
 * ¿Para qué nos sirve?: Tipar los roles gestionados por `RolesService` entre Supabase, `localStorage` y la pantalla de gestión de roles.
 */
export interface RolConfig {
  id?: string;
  nombre: string;
  descripcion: string;
  permisos: SeccionAdmin[];
  es_sistema?: boolean;
  created_at?: string;
}

/**
 * ¿Qué hace?: Catálogo constante que asocia cada sección administrativa (`SeccionAdmin`) con su etiqueta legible, ícono y segmento de ruta.
 * ¿Qué necesita y qué devuelve?: No recibe argumentos; exporta un arreglo constante tipado de metadatos de navegación administrativa.
 * ¿Para qué nos sirve?: Dibujar menús y checkboxes de permisos en el HTML del administrador y calcular la primera ruta accesible para un rol.
 */
export const SECCIONES_ADMIN_CATALOGO: { id: SeccionAdmin; label: string; icon: string; icono: string; ruta: string }[] = [
  { id: 'reportes', label: 'Reportes y Estadísticas (Home)', icon: '📊', icono: '📊', ruta: 'home' },
  { id: 'peliculas', label: 'Películas, Funciones y Propuestas', icon: '🎬', icono: '🎬', ruta: 'peliculas' },
  { id: 'combos', label: 'Candy Bar y Combos', icon: '🍿', icono: '🍿', ruta: 'combos' },
  { id: 'salas', label: 'Salas de Cine', icon: '🪑', icono: '🪑', ruta: 'salas' },
  { id: 'cupones', label: 'Cupones de Descuento', icon: '🎟️', icono: '🎟️', ruta: 'cupones' },
  { id: 'historial', label: 'Historial de Auditoría', icon: '📋', icono: '📋', ruta: 'historial' },
  { id: 'roles', label: 'Gestión de Roles y Permisos', icon: '🔐', icono: '🔐', ruta: 'roles' }
];

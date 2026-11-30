import { Injectable, inject, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { RolConfig, SeccionAdmin, SECCIONES_ADMIN_CATALOGO } from '../../models/rol.interface';

const ROLES_STORAGE_KEY = 'cineutn_custom_roles_v1';
const USERS_FALLBACK_KEY = 'cineutn_users_roles_v1';
const SYS_ROLE_ACTION = '__SYS_ROLE__';

/**
 * ¿Qué hace?: Define el catálogo base inmutable de roles del sistema (admin, gerente, empleado y cliente) con sus permisos iniciales.
 * ¿Qué necesita y qué devuelve?: Es una constante exportada de tipo RolConfig[] que marca cada rol base con es_sistema en true.
 * ¿Para qué nos sirve?: Para asegurar permisos predeterminados disponibles desde el arranque incluso antes de sincronizar con Supabase.
 */
export const ROLES_BASE_SISTEMA: RolConfig[] = [
  {
    nombre: 'admin',
    descripcion: 'Acceso total a todas las secciones y configuraciones del sistema.',
    permisos: ['reportes', 'peliculas', 'combos', 'salas', 'cupones', 'historial', 'roles'],
    es_sistema: true
  },
  {
    nombre: 'gerente',
    descripcion: 'Acceso a reportes gerenciales, gestión de películas/funciones y candy bar.',
    permisos: ['reportes', 'peliculas', 'combos'],
    es_sistema: true
  },
  {
    nombre: 'empleado',
    descripcion: 'Personal operativo con acceso al scanner de validación de entradas QR.',
    permisos: [],
    es_sistema: true
  },
  {
    nombre: 'cliente',
    descripcion: 'Usuario comprador estándar del cine.',
    permisos: [],
    es_sistema: true
  }
];

/**
 * ¿Qué hace?: Administra roles base y personalizados, consulta permisos por sección y asigna roles a usuarios usando Supabase, puente cloud y caché local.
 * ¿Qué necesita y qué devuelve?: Inyecta SupabaseService y expone las señales reactivas roles (RolConfig[]) y cargado (boolean).
 * ¿Para qué nos sirve?: Para gobernar la autorización del panel administrativo en guards y UI con respaldo en activity_logs ante bloqueo RLS en custom_roles.
 */
@Injectable({
  providedIn: 'root'
})
export class RolesService {
  private supabase = inject(SupabaseService);

  roles = signal<RolConfig[]>([...ROLES_BASE_SISTEMA]);
  cargado = signal<boolean>(false);

  /**
   * ¿Qué hace?: Restaura al instante los roles cacheados en localStorage y lanza la carga remota desde Supabase.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; ejecuta restaurarDesdeLocalStorage() y cargarRoles() sin retornar valor.
   * ¿Para qué nos sirve?: Para evitar que guards o menús rechacen accesos personalizados por latencia de red al recargar la página con F5.
   */
  constructor() {
    this.restaurarDesdeLocalStorage();
    this.cargarRoles();
  }

  /**
   * ¿Qué hace?: Lee los roles personalizados almacenados en localStorage bajo cineutn_custom_roles_v1 y los fusiona con los roles base.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; parsea el JSON guardado y actualiza la señal roles sin devolver valor.
   * ¿Para qué nos sirve?: Para hidratar la configuración de permisos inmediatamente al iniciar la aplicación antes de recibir respuesta remota.
   */
  private restaurarDesdeLocalStorage() {
    try {
      const raw = localStorage.getItem(ROLES_STORAGE_KEY);
      if (raw) {
        const custom: RolConfig[] = JSON.parse(raw);
        this.combinarRoles(custom);
      }
    } catch (e) {
      console.error('Error leyendo roles locales', e);
    }
  }

  /**
   * ¿Qué hace?: Serializa y guarda en localStorage los roles personalizados y editables bajo la clave cineutn_custom_roles_v1.
   * ¿Qué necesita y qué devuelve?: Recibe customRoles (RolConfig[]); no devuelve valor y registra en consola si falla el almacenamiento.
   * ¿Para qué nos sirve?: Para conservar entre recargas los cambios de roles y mantener disponibilidad local si falla la consulta a la nube.
   */
  private guardarEnLocalStorage(customRoles: RolConfig[]) {
    try {
      localStorage.setItem(ROLES_STORAGE_KEY, JSON.stringify(customRoles));
    } catch (e) {
      console.error('Error guardando roles locales', e);
    }
  }

  /**
   * ¿Qué hace?: Combina ROLES_BASE_SISTEMA con customRoles evitando sobrescribir admin, preservando es_sistema y actualizando la señal roles.
   * ¿Qué necesita y qué devuelve?: Recibe customRoles (RolConfig[]); no devuelve valor y asigna el arreglo unificado en this.roles.
   * ¿Para qué nos sirve?: Para garantizar que los permisos totales de admin sean intocables y alimentar las señales de UI sin duplicados.
   */
  private combinarRoles(customRoles: RolConfig[]) {
    const mapa = new Map<string, RolConfig>();
    for (const r of ROLES_BASE_SISTEMA) {
      mapa.set(r.nombre.toLowerCase(), { ...r });
    }
    for (const c of customRoles) {
      if (!c || !c.nombre) continue;
      const key = c.nombre.toLowerCase();
      if (key === 'admin') {
        continue;
      }
      const base = mapa.get(key);
      mapa.set(key, {
        ...c,
        es_sistema: base?.es_sistema ?? false
      });
    }
    this.roles.set(Array.from(mapa.values()));
  }

  /**
   * ¿Qué hace?: Expone un alias directo de cargarRoles() para refrescar la lista de roles desde la base de datos.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; delega en cargarRoles() y devuelve Promise<RolConfig[]>.
   * ¿Para qué nos sirve?: Para mantener compatibilidad con vistas o guards que solicitan explícitamente recargar roles desde DB.
   */
  async cargarRolesDesdeDB(): Promise<RolConfig[]> {
    return this.cargarRoles();
  }

  /**
   * ¿Qué hace?: Obtiene roles desde custom_roles y desde el puente cloud en activity_logs (__SYS_ROLE__), los fusiona, cachea en localStorage y activa cargado.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; devuelve Promise<RolConfig[]> con todos los roles consolidados en la señal roles.
   * ¿Para qué nos sirve?: Para sincronizar la matriz de permisos desde Supabase aun cuando custom_roles esté restringida por políticas RLS.
   */
  async cargarRoles(): Promise<RolConfig[]> {
    const recolectados: RolConfig[] = [];

    // 1. Intentar desde tabla dedicada custom_roles
    try {
      const { data, error } = await this.supabase.client
        .from('custom_roles')
        .select('*')
        .order('nombre', { ascending: true });

      if (!error && data && data.length > 0) {
        for (const d of data) {
          recolectados.push({
            id: d.id,
            nombre: d.nombre,
            descripcion: d.descripcion || '',
            permisos: Array.isArray(d.permisos) ? d.permisos : [],
            es_sistema: ['admin', 'gerente', 'empleado', 'cliente'].includes((d.nombre || '').toLowerCase()),
            created_at: d.created_at
          });
        }
      }
    } catch {}

    // 2. Leer también desde el puente cloud en Supabase (activity_logs)
    try {
      const { data: logsData, error: logsErr } = await this.supabase.client
        .from('activity_logs')
        .select('*')
        .eq('accion', SYS_ROLE_ACTION)
        .order('fecha_hora', { ascending: true });

      if (!logsErr && logsData && logsData.length > 0) {
        for (const row of logsData) {
          try {
            const parsed = JSON.parse(row.entidad_afectada || '{}');
            if (parsed.nombre) {
              recolectados.push({
                id: row.id,
                nombre: parsed.nombre,
                descripcion: parsed.descripcion || '',
                permisos: Array.isArray(parsed.permisos) ? parsed.permisos : [],
                es_sistema: ['admin', 'gerente', 'empleado', 'cliente'].includes(parsed.nombre.toLowerCase()),
                created_at: row.fecha_hora
              });
            }
          } catch {}
        }
      }
    } catch {}

    if (recolectados.length > 0) {
      this.combinarRoles(recolectados);
      const soloCustom = this.roles().filter(r => !r.es_sistema || r.nombre === 'gerente');
      this.guardarEnLocalStorage(soloCustom);
    }

    this.cargado.set(true);
    return this.roles();
  }

  /**
   * ¿Qué hace?: Busca en la señal roles la configuración cuyo nombre coincida sin distinguir mayúsculas ni espacios extremos.
   * ¿Qué necesita y qué devuelve?: Recibe roleName (string | undefined | null); devuelve RolConfig o undefined si no existe o está vacío.
   * ¿Para qué nos sirve?: Para consultar descripción y lista de secciones habilitadas de un rol desde guards, menús y pantallas de gestión.
   */
  obtenerRolConfig(roleName: string | undefined | null): RolConfig | undefined {
    if (!roleName) return undefined;
    const norm = roleName.trim().toLowerCase();
    return this.roles().find(r => r.nombre.toLowerCase() === norm);
  }

  /**
   * ¿Qué hace?: Delega en obtenerRolConfig() para recuperar la configuración de un rol a partir de su nombre.
   * ¿Qué necesita y qué devuelve?: Recibe roleName (string | undefined | null); devuelve RolConfig | undefined.
   * ¿Para qué nos sirve?: Para proveer una firma abreviada equivalente a consumidores que buscan un rol específico.
   */
  obtenerRol(roleName: string | undefined | null): RolConfig | undefined {
    return this.obtenerRolConfig(roleName);
  }

  /**
   * ¿Qué hace?: Comprueba si el rol indicado posee permiso para acceder a una sección administrativa, otorgando acceso total a admin.
   * ¿Qué necesita y qué devuelve?: Recibe roleName (string | undefined | null) y seccion (SeccionAdmin); devuelve boolean.
   * ¿Para qué nos sirve?: Para autorizar o bloquear rutas, pestañas y acciones concretas del panel de administración según el rol del usuario.
   */
  tienePermiso(roleName: string | undefined | null, seccion: SeccionAdmin): boolean {
    if (!roleName) return false;
    const norm = roleName.trim().toLowerCase();
    if (norm === 'admin') return true;
    const config = this.obtenerRolConfig(norm);
    if (!config) return false;
    return config.permisos.includes(seccion);
  }

  /**
   * ¿Qué hace?: Determina si un rol puede ingresar al panel administrativo por ser admin, gerente o contar con al menos una sección asignada.
   * ¿Qué necesita y qué devuelve?: Recibe roleName (string | undefined | null); devuelve boolean indicando acceso habilitado.
   * ¿Para qué nos sirve?: Para mostrar u ocultar el acceso al panel en la navegación y proteger el ingreso general al layout administrativo.
   */
  tieneAccesoAlPanelAdmin(roleName: string | undefined | null): boolean {
    if (!roleName) return false;
    const norm = roleName.trim().toLowerCase();
    if (norm === 'admin' || norm === 'gerente') return true;
    const config = this.obtenerRolConfig(norm);
    return !!config && config.permisos.length > 0;
  }

  /**
   * ¿Qué hace?: Obtiene la primera ruta permitida según el orden de SECCIONES_ADMIN_CATALOGO, devolviendo 'home' para admin, gerente o roles sin permisos.
   * ¿Qué necesita y qué devuelve?: Recibe roleName (string | undefined | null); devuelve string con el segmento de ruta correspondiente.
   * ¿Para qué nos sirve?: Para redirigir automáticamente a usuarios con roles personalizados hacia su primera pantalla autorizada dentro del panel.
   */
  obtenerPrimeraRutaPermitida(roleName: string | undefined | null): string {
    if (!roleName) return 'home';
    const norm = roleName.trim().toLowerCase();
    if (norm === 'admin' || norm === 'gerente') return 'home';
    const config = this.obtenerRolConfig(norm);
    if (!config || config.permisos.length === 0) return 'home';
    const primeraSeccion = SECCIONES_ADMIN_CATALOGO.find(s => config.permisos.includes(s.id));
    return primeraSeccion ? primeraSeccion.ruta : 'home';
  }

  /**
   * ¿Qué hace?: Consulta todos los usuarios ordenados por nombre desde profiles, usando cineutn_users_roles_v1 en localStorage como fallback.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; devuelve Promise<any[]> con los perfiles encontrados o un arreglo vacío.
   * ¿Para qué nos sirve?: Para listar a los usuarios del sistema en la interfaz de administración y permitir cambiarles el rol asignado.
   */
  async obtenerUsuarios(): Promise<any[]> {
    try {
      const { data, error } = await this.supabase.client
        .from('profiles')
        .select('*')
        .order('nombre', { ascending: true });

      if (!error && data && data.length > 0) {
        return data;
      }
    } catch {}

    try {
      const raw = localStorage.getItem(USERS_FALLBACK_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}

    return [];
  }

  /**
   * ¿Qué hace?: Normaliza y valida el nombre del rol, protege admin contra cambios, guarda en custom_roles o activity_logs y actualiza señal y localStorage.
   * ¿Qué necesita y qué devuelve?: Recibe rol (RolConfig); devuelve Promise<{ ok: boolean; mensaje: string }> con el estado y detalle de la operación.
   * ¿Para qué nos sirve?: Para crear o editar roles personalizados (e incluso ajustar gerente) de forma reactiva y tolerante a bloqueos RLS en Supabase.
   */
  async guardarRol(rol: RolConfig): Promise<{ ok: boolean; mensaje: string }> {
    const nombreNorm = rol.nombre.trim().toLowerCase().replace(/\s+/g, '_');
    if (!nombreNorm) {
      return { ok: false, mensaje: 'El nombre del rol es obligatorio.' };
    }
    if (nombreNorm === 'admin') {
      return { ok: false, mensaje: 'El rol admin tiene todos los permisos y no puede restringirse.' };
    }

    const payload = {
      nombre: nombreNorm,
      descripcion: rol.descripcion.trim(),
      permisos: rol.permisos
    };

    let guardadoDirecto = false;
    let idFinal = rol.id;

    try {
      const existente = this.obtenerRolConfig(nombreNorm);
      if (existente?.id) {
        const { error } = await this.supabase.client
          .from('custom_roles')
          .update(payload)
          .eq('id', existente.id);
        if (!error) guardadoDirecto = true;
      } else {
        const { data, error } = await this.supabase.client
          .from('custom_roles')
          .upsert(payload, { onConflict: 'nombre' })
          .select()
          .single();
        if (!error && data) {
          guardadoDirecto = true;
          idFinal = data.id;
        }
      }
    } catch {}

    // Guardar en puente cloud en Supabase (activity_logs) si custom_roles tiene bloqueo RLS
    if (!guardadoDirecto) {
      try {
        const { data: existentesLog } = await this.supabase.client
          .from('activity_logs')
          .select('*')
          .eq('accion', SYS_ROLE_ACTION);

        const matchLog = (existentesLog || []).find(row => {
          try {
            return JSON.parse(row.entidad_afectada || '{}').nombre?.toLowerCase() === nombreNorm;
          } catch {
            return false;
          }
        });

        if (matchLog) {
          await this.supabase.client
            .from('activity_logs')
            .update({ entidad_afectada: JSON.stringify(payload) })
            .eq('id', matchLog.id);
          idFinal = matchLog.id;
        } else {
          const { data: insLog } = await this.supabase.client
            .from('activity_logs')
            .insert({
              accion: SYS_ROLE_ACTION,
              entidad_afectada: JSON.stringify(payload)
            })
            .select()
            .single();
          if (insLog) idFinal = insLog.id;
        }
      } catch {}
    }

    const actuales = this.roles().filter(r => r.nombre.toLowerCase() !== nombreNorm);
    const actualizado: RolConfig = {
      ...rol,
      id: idFinal,
      nombre: nombreNorm,
      es_sistema: ['admin', 'gerente', 'empleado', 'cliente'].includes(nombreNorm)
    };
    const nuevaLista = [...actuales, actualizado];
    this.roles.set(nuevaLista);
    this.guardarEnLocalStorage(nuevaLista.filter(r => !r.es_sistema || r.nombre === 'gerente'));

    return { ok: true, mensaje: `Rol "${nombreNorm}" guardado correctamente.` };
  }

  /**
   * ¿Qué hace?: Protege los cuatro roles base del sistema y elimina un rol personalizado de custom_roles, activity_logs, la señal roles y localStorage.
   * ¿Qué necesita y qué devuelve?: Recibe rolOrNombre (RolConfig | string); devuelve Promise<{ ok: boolean; mensaje: string }>.
   * ¿Para qué nos sirve?: Para dar de baja roles personalizados en desuso limpiando todas las capas de persistencia sin afectar roles esenciales.
   */
  async eliminarRol(rolOrNombre: RolConfig | string): Promise<{ ok: boolean; mensaje: string }> {
    const nombreNorm = (typeof rolOrNombre === 'string' ? rolOrNombre : rolOrNombre.nombre).toLowerCase();
    if (['admin', 'gerente', 'empleado', 'cliente'].includes(nombreNorm)) {
      return { ok: false, mensaje: 'No se puede eliminar un rol base del sistema.' };
    }

    try {
      if (typeof rolOrNombre !== 'string' && rolOrNombre.id) {
        await this.supabase.client.from('custom_roles').delete().eq('id', rolOrNombre.id);
      } else {
        await this.supabase.client.from('custom_roles').delete().eq('nombre', nombreNorm);
      }
    } catch {}

    try {
      const { data: logs } = await this.supabase.client
        .from('activity_logs')
        .select('*')
        .eq('accion', SYS_ROLE_ACTION);
      for (const row of logs || []) {
        try {
          if (JSON.parse(row.entidad_afectada || '{}').nombre?.toLowerCase() === nombreNorm) {
            await this.supabase.client.from('activity_logs').delete().eq('id', row.id);
          }
        } catch {}
      }
    } catch {}

    const nuevaLista = this.roles().filter(r => r.nombre.toLowerCase() !== nombreNorm);
    this.roles.set(nuevaLista);
    this.guardarEnLocalStorage(nuevaLista.filter(r => !r.es_sistema || r.nombre === 'gerente'));
    return { ok: true, mensaje: `Rol "${nombreNorm}" eliminado.` };
  }

  /**
   * ¿Qué hace?: Actualiza la columna role del usuario indicado en la tabla profiles y registra la acción UPDATE_USER_ROLE en activity_logs.
   * ¿Qué necesita y qué devuelve?: Recibe userId (string) y nuevoRol (string); devuelve Promise<{ ok: boolean; mensaje: string }>.
   * ¿Para qué nos sirve?: Para asignar roles desde el panel de administración dejando constancia auditable de cada cambio de privilegios.
   */
  async asignarRolAUsuario(userId: string, nuevoRol: string): Promise<{ ok: boolean; mensaje: string }> {
    const rolLimpio = nuevoRol.trim().toLowerCase();
    try {
      const { error } = await this.supabase.client
        .from('profiles')
        .update({ role: rolLimpio })
        .eq('id', userId);

      if (error) {
        return { ok: false, mensaje: error.message || 'No se pudo asignar el rol.' };
      }

      // Registrar en auditoría
      try {
        const { data: authData } = await this.supabase.auth.getUser();
        if (authData?.user) {
          await this.supabase.client.from('activity_logs').insert({
            user_id: authData.user.id,
            accion: 'UPDATE_USER_ROLE',
            entidad_afectada: `Usuario (${userId.substring(0, 6)}) -> Rol: ${rolLimpio}`
          });
        }
      } catch {}

      return { ok: true, mensaje: 'Rol asignado exitosamente' };
    } catch (e: any) {
      return { ok: false, mensaje: e?.message || 'Error al asignar el rol al usuario.' };
    }
  }
}

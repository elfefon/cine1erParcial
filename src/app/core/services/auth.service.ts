import { Injectable, inject, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Usuario } from '../../models/usuario.interface';
import { User } from '@supabase/supabase-js';

const USER_CACHE_KEY = 'cineutn_cached_user_v1';

/**
 * ¿Qué hace?: Centraliza la autenticación con Supabase Auth, sincroniza el perfil público y mantiene el estado de sesión en la señal usuarioActual.
 * ¿Qué necesita y qué devuelve?: Inyecta SupabaseService y recibe credenciales o datos de registro; devuelve promesas de sesión y actualiza usuarioActual (Usuario | null).
 * ¿Para qué nos sirve?: Para compartir el usuario autenticado en toda la app y evitar parpadeos o pérdida de sesión al recargar con F5 gracias al cache local.
 */
@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private supabaseService = inject(SupabaseService);
  public usuarioActual = signal<Usuario | null>(this.leerCacheUsuario());
  private sessionInitPromise: Promise<Usuario | null> | null = null;

  /**
   * ¿Qué hace?: Inicia automáticamente la recuperación de la sesión activa al instanciar el servicio.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; ejecuta initSession() y guarda su promesa en sessionInitPromise sin retornar valor adicional.
   * ¿Para qué nos sirve?: Para que guards y componentes esperen una única inicialización compartida sin lanzar múltiples consultas concurrentes de sesión.
   */
  constructor() {
    this.sessionInitPromise = this.initSession();
  }

  /**
   * ¿Qué hace?: Lee y deserializa de forma segura el perfil del usuario almacenado en localStorage bajo la clave cineutn_cached_user_v1.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros y consulta localStorage; devuelve el objeto Usuario cacheado o null si no existe o falla el parseo.
   * ¿Para qué nos sirve?: Para hidratar de inmediato la señal usuarioActual antes de la respuesta de red y evitar UI deslogueada al recargar con F5.
   */
  private leerCacheUsuario(): Usuario | null {
    try {
      const raw = localStorage.getItem(USER_CACHE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  /**
   * ¿Qué hace?: Persiste o elimina en localStorage la copia local del usuario autenticado según el valor recibido.
   * ¿Qué necesita y qué devuelve?: Recibe user (Usuario | null); si existe lo guarda en JSON y si es null remueve la clave, sin devolver valor.
   * ¿Para qué nos sirve?: Para mantener sincronizado el respaldo local con la sesión vigente y limpiar datos del usuario al cerrar sesión.
   */
  private guardarCacheUsuario(user: Usuario | null) {
    try {
      if (user) {
        localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user));
      } else {
        localStorage.removeItem(USER_CACHE_KEY);
      }
    } catch {}
  }

  /**
   * ¿Qué hace?: Verifica la sesión inicial en Supabase, carga el perfil correspondiente y registra el listener onAuthStateChange.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros y consulta supabaseService.auth; devuelve Promise<Usuario | null> con el usuario resuelto.
   * ¿Para qué nos sirve?: Para sincronizar la señal usuarioActual al arrancar, conservar el cache ante errores momentáneos de red y reaccionar a cambios de sesión.
   */
  private async initSession(): Promise<Usuario | null> {
    try {
      const { data: { session } } = await this.supabaseService.auth.getSession();
      if (session?.user) {
        await this.loadUserProfile(session.user);
      } else {
        this.usuarioActual.set(null);
        this.guardarCacheUsuario(null);
      }
    } catch {
      // Mantener cache si hubo error de red momentáneo
    }

    this.supabaseService.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        await this.loadUserProfile(session.user);
      } else {
        this.usuarioActual.set(null);
        this.guardarCacheUsuario(null);
      }
    });

    return this.usuarioActual();
  }

  /**
   * ¿Qué hace?: Garantiza que la inicialización de sesión haya finalizado antes de leer el usuario autenticado.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; espera sessionInitPromise o consulta getSession() si aún falta usuario y devuelve Promise<Usuario | null>.
   * ¿Para qué nos sirve?: Para evitar condiciones de carrera en guards, compras o listas de espera cuando el usuario recarga con F5 o entra por enlace directo.
   */
  async ensureSessionLoaded(): Promise<Usuario | null> {
    if (this.usuarioActual()) {
      return this.usuarioActual();
    }
    if (this.sessionInitPromise) {
      await this.sessionInitPromise;
    }
    if (!this.usuarioActual()) {
      const { data: { session } } = await this.supabaseService.auth.getSession();
      if (session?.user) {
        await this.loadUserProfile(session.user);
      }
    }
    return this.usuarioActual();
  }

  /**
   * ¿Qué hace?: Consulta la tabla profiles para el usuario autenticado y arma un perfil fallback con user_metadata si no hay registro en base.
   * ¿Qué necesita y qué devuelve?: Recibe user (User de Supabase Auth); no devuelve valor (Promise<void>), pero actualiza usuarioActual y localStorage.
   * ¿Para qué nos sirve?: Para hidratar el rol y atributos extendidos del usuario en la señal reactiva aun cuando la tabla pública no responda datos.
   */
  private async loadUserProfile(user: User) {
    try {
      const { data } = await this.supabaseService.client
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (data) {
        const usuario: Usuario = {
          ...data,
          role: data.role || 'cliente',
          email: user.email || ''
        };
        this.usuarioActual.set(usuario);
        this.guardarCacheUsuario(usuario);
      } else {
        const fallbackUser: Usuario = {
          id: user.id,
          nombre: (user.user_metadata as any)?.nombre || user.email?.split('@')[0] || 'Usuario',
          email: user.email || '',
          role: (user.user_metadata as any)?.role || 'cliente'
        };
        this.usuarioActual.set(fallbackUser);
        this.guardarCacheUsuario(fallbackUser);
      }
    } catch (e) {
      console.error('Error loading user profile', e);
    }
  }

  /**
   * ¿Qué hace?: Autentica al usuario con correo y contraseña mediante Supabase Auth y carga su perfil en memoria.
   * ¿Qué necesita y qué devuelve?: Recibe email y password (string); devuelve los datos de sesión de Supabase o lanza el error de autenticación.
   * ¿Para qué nos sirve?: Para resolver el inicio de sesión dejando la señal usuarioActual y su rol listos antes de redirigir al usuario.
   */
  async signIn(email: string, password: string) {
    const { data, error } = await this.supabaseService.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (data.user) {
      await this.loadUserProfile(data.user);
    }
    return data;
  }

  /**
   * ¿Qué hace?: Registra un nuevo cliente en Supabase Auth, crea su fila en profiles y genera un cupón de bienvenida del 20% en coupons.
   * ¿Qué necesita y qué devuelve?: Recibe email, password, nombre y datos opcionales de perfil; devuelve la respuesta data del signUp o lanza error si falla el alta.
   * ¿Para qué nos sirve?: Para completar el registro de clientes con sus atributos promocionales y otorgar automáticamente el cupón BIENVENIDO de primera compra.
   */
  async signUp(
    email: string,
    password: string,
    nombre: string,
    fecha_nacimiento?: string,
    tipo_sangre?: string,
    color_ojos?: string,
    vacaciones_anuales?: string | number
  ) {
    const { data, error } = await this.supabaseService.auth.signUp({
      email,
      password,
      options: {
        data: {
          nombre,
          role: 'cliente',
          fecha_nacimiento: fecha_nacimiento,
          tipo_sangre: tipo_sangre,
          color_ojos: color_ojos,
          vacaciones_anuales: vacaciones_anuales
        }
      }
    });

    if (error) throw error;

    if (data.user) {
      const { error: insertError } = await this.supabaseService.client
        .from('profiles')
        .insert({
          id: data.user.id,
          nombre: nombre,
          role: 'cliente',
          fecha_nacimiento: fecha_nacimiento,
          tipo_sangre: tipo_sangre,
          color_ojos: color_ojos,
          vacaciones_anuales: vacaciones_anuales
        });

      if (insertError) {
        console.error('Error insertando usuario en la tabla pública:', insertError);
      } else {
        const cuponCode = `BIENVENIDO-${data.user.id.substring(0, 6).toUpperCase()}`;
        await this.supabaseService.client.from('coupons').insert({
          codigo: cuponCode,
          porcentaje_descuento: 20,
          es_primera_compra: true,
          edad_minima: 0,
          activo: true
        });
      }
    }

    return data;
  }

  /**
   * ¿Qué hace?: Borra la caché local, limpia la señal usuarioActual a null y cierra la sesión activa en Supabase Auth.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; ejecuta signOut() remoto y devuelve Promise<void>.
   * ¿Para qué nos sirve?: Para cerrar la sesión de manera inmediata en la interfaz y asegurar que no queden credenciales ni permisos retenidos en el navegador.
   */
  async signOut() {
    this.guardarCacheUsuario(null);
    this.usuarioActual.set(null);
    await this.supabaseService.auth.signOut();
  }
}

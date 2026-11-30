import { Component, inject, signal, effect, OnDestroy } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterOutlet, RouterLink, RouterLinkActive, Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { CartService } from '../../../core/services/cart.service';
import { SupabaseService } from '../../../core/services/supabase.service';
import { WaitlistService } from '../../../core/services/waitlist.service';

/**
 * ¿Qué hace?: Define el layout principal del módulo cliente con barra de navegación, menú móvil, carrito y centro de notificaciones en tiempo real.
 * ¿Qué necesita y qué devuelve?: Recibe: estado inyectado de `AuthService`, `CartService`, `WaitlistService`, `SupabaseService` y `Router`. Devuelve: contenedor visual persistente y gestión de notificaciones.
 * ¿Para qué nos sirve?: Centralizar la navegación del cliente y escuchar alertas en vivo de turnos de lista de espera, funciones canceladas y preventas.
 */
@Component({
  selector: 'app-layout-cliente',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, DatePipe],
  templateUrl: './layout-cliente.component.html',
  styleUrl: './layout-cliente.component.css'
})
export class LayoutClienteComponent implements OnDestroy {
  authService = inject(AuthService);
  cart = inject(CartService);
  private router = inject(Router);
  private supabase = inject(SupabaseService);
  private waitlistService = inject(WaitlistService);

  isMobileMenuOpen = signal(false);
  isNotifMenuOpen = signal(false);
  notificaciones = signal<any[]>([]);

  private notifChannel: any;

  /**
   * ¿Qué hace?: Registra un `effect` reactivo que carga las notificaciones y abre Supabase Realtime cuando hay usuario logueado, o limpia el estado al cerrar sesión.
   * ¿Qué necesita y qué devuelve?: Recibe: señal `authService.usuarioActual()`. Devuelve: sin retorno (`void`); ejecuta carga inicial y suscripción o limpieza de canales.
   * ¿Para qué nos sirve?: Mantener sincronizada la campana de notificaciones automáticamente ante cambios de sesión sin intervención manual.
   */
  constructor() {
    effect(() => {
      const user = this.authService.usuarioActual();
      if (user) {
        this.cargarNotificaciones();
        this.suscribirRealtimeNotificaciones(user.id);
      } else {
        this.notificaciones.set([]);
        this.limpiarRealtime();
      }
    });
  }

  /**
   * ¿Qué hace?: Crea una suscripción de Supabase Realtime filtrada por `userId` para escuchar inserciones en `user_notifications` y `activity_logs` (`__SYS_NOTIF__`).
   * ¿Qué necesita y qué devuelve?: Recibe: `userId` (`string` UUID del usuario). Devuelve: sin retorno (`void`); guarda `notifChannel`, dispara notificaciones push y recarga el listado.
   * ¿Para qué nos sirve?: Alertar al cliente al instante con toast y notificación push cuando se libera un turno en lista de espera o recibe un aviso del cine.
   */
  private suscribirRealtimeNotificaciones(userId: string) {
    this.limpiarRealtime();
    try {
      this.notifChannel = this.supabase.client
        .channel(`user_notifs_${userId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'user_notifications',
            filter: `user_id=eq.${userId}`
          },
          payload => {
            const nueva = payload.new as any;
            if (nueva?.mensaje) {
              this.waitlistService.dispararPushNotification(
                nueva.tipo === 'WAITLIST_TURNO'
                  ? '🎟️ ¡Se liberó un lugar en tu Lista de Espera!'
                  : '🔔 Notificación de CineUTN',
                nueva.mensaje
              );
            }
            this.cargarNotificaciones();
          }
        )
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'activity_logs',
            filter: `user_id=eq.${userId}`
          },
          payload => {
            const nueva = payload.new as any;
            if (nueva?.accion === '__SYS_NOTIF__') {
              try {
                const parsed = JSON.parse(nueva.entidad_afectada || '{}');
                if (parsed.mensaje) {
                  this.waitlistService.dispararPushNotification(
                    parsed.tipo === 'WAITLIST_TURNO'
                      ? '🎟️ ¡Se liberó un lugar en tu Lista de Espera!'
                      : '🔔 Notificación de CineUTN',
                    parsed.mensaje
                  );
                }
              } catch {}
              this.cargarNotificaciones();
            }
          }
        )
        .subscribe();
    } catch {
      // Ignorar si realtime no está activo
    }
  }

  /**
   * ¿Qué hace?: Cancela la suscripción activa del canal de notificaciones en tiempo real si existe.
   * ¿Qué necesita y qué devuelve?: Recibe: propiedad interna `notifChannel`. Devuelve: sin retorno (`void`); remueve el canal en Supabase y lo deja en `null`.
   * ¿Para qué nos sirve?: Prevenir suscripciones duplicadas y conexiones abiertas cuando cambia la sesión o se destruye el componente.
   */
  private limpiarRealtime() {
    if (this.notifChannel) {
      this.supabase.client.removeChannel(this.notifChannel);
      this.notifChannel = null;
    }
  }

  /**
   * ¿Qué hace?: Hook del ciclo de vida de Angular que desconecta el canal Realtime al desmontar el layout.
   * ¿Qué necesita y qué devuelve?: Recibe: estado actual de `notifChannel`. Devuelve: sin retorno (`void`); invoca `limpiarRealtime()`.
   * ¿Para qué nos sirve?: Evitar fugas de memoria y listeners huérfanos en Supabase cuando el cliente sale de esta vista.
   */
  ngOnDestroy() {
    this.limpiarRealtime();
  }

  /**
   * ¿Qué hace?: Reúne, deduplica y ordena cronológicamente las notificaciones desde `user_notifications`, `activity_logs`, almacenamiento local y `movie_subscriptions`.
   * ¿Qué necesita y qué devuelve?: Recibe: usuario actual desde `authService.usuarioActual()`. Devuelve: `Promise<void>`; actualiza el signal `notificaciones`.
   * ¿Para qué nos sirve?: Hidratar la lista desplegable de la campana con avisos de waitlist, cancelaciones, propuestas y suscripciones a preventas.
   */
  async cargarNotificaciones() {
    const user = this.authService.usuarioActual();
    if (!user) return;
    
    const listaCombinada: any[] = [];

    // 1. Notificaciones de user_notifications (Waitlist 15 min, Cancelación de función, Propuestas)
    try {
      const { data: userNotifs } = await this.supabase.client
        .from('user_notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (userNotifs) {
        for (const n of userNotifs) {
          listaCombinada.push({
            id: n.id,
            origen: 'user_notifications',
            tipo: n.tipo,
            mensaje: n.mensaje,
            metadata: n.metadata,
            fecha: n.created_at
          });
        }
      }
    } catch {}

    // 2. Notificaciones desde el puente cloud en Supabase (activity_logs __SYS_NOTIF__)
    try {
      const cloudNotifs = await this.waitlistService.obtenerNotificacionesCloudUsuario(user.id);
      for (const cn of cloudNotifs) {
        if (!listaCombinada.some(x => x.id === cn.id)) {
          listaCombinada.push({
            id: cn.id,
            origen: 'activity_logs',
            tipo: cn.tipo,
            mensaje: cn.mensaje,
            metadata: cn.metadata,
            fecha: cn.fecha
          });
        }
      }
    } catch {}

    // 3. Notificaciones locales (fallback cuando no hay tabla o offline)
    const locales = this.waitlistService.leerNotificacionesLocales(user.id);
    for (const loc of locales) {
      if (!listaCombinada.some(x => x.id === loc.id)) {
        listaCombinada.push({
          id: loc.id,
          origen: 'local',
          tipo: loc.tipo,
          mensaje: loc.mensaje,
          metadata: loc.metadata,
          fecha: loc.fecha
        });
      }
    }

    // 4. Suscripciones a preventas (movie_subscriptions)
    try {
      const { data } = await this.supabase.client
        .from('movie_subscriptions')
        .select('*, movies(nombre)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
        
      if (data) {
        for (const sub of data) {
          listaCombinada.push({
            id: sub.id,
            origen: 'movie_subscriptions',
            tipo: 'PREVENTA',
            mensaje: `Te suscribiste a las preventas de "${sub.movies?.nombre}".`,
            fecha: sub.created_at
          });
        }
      }
    } catch {}

    listaCombinada.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
    this.notificaciones.set(listaCombinada);
  }

  /**
   * ¿Qué hace?: Alterna la apertura o cierre del menú de notificaciones y recarga la lista cuando pasa a estar abierto.
   * ¿Qué necesita y qué devuelve?: Recibe: estado actual de `isNotifMenuOpen()`. Devuelve: sin retorno (`void`); actualiza `isNotifMenuOpen` y llama a `cargarNotificaciones()`.
   * ¿Para qué nos sirve?: Permitir que el usuario despliegue la campana desde el navbar viendo siempre sus avisos más recientes.
   */
  toggleNotifMenu() {
    const next = !this.isNotifMenuOpen();
    this.isNotifMenuOpen.set(next);
    if (next) {
      this.cargarNotificaciones();
    }
  }

  /**
   * ¿Qué hace?: Elimina una notificación de su tabla de origen en Supabase (`movie_subscriptions`, `user_notifications` o `activity_logs`), del caché local y del signal.
   * ¿Qué necesita y qué devuelve?: Recibe: `notif` (objeto con `id` y `origen`). Devuelve: `Promise<void>`; borra el registro y filtra `notificaciones`.
   * ¿Para qué nos sirve?: Dejar que el cliente descarte notificaciones leídas o antiguas sin necesidad de recargar la página.
   */
  async eliminarNotificacion(notif: any) {
    if (notif.origen === 'movie_subscriptions') {
      await this.supabase.client.from('movie_subscriptions').delete().eq('id', notif.id);
    } else if (notif.origen === 'user_notifications') {
      await this.supabase.client.from('user_notifications').delete().eq('id', notif.id);
    } else if (notif.origen === 'activity_logs') {
      await this.supabase.client.from('activity_logs').delete().eq('id', notif.id).eq('accion', '__SYS_NOTIF__');
    }
    this.waitlistService.eliminarNotificacionLocal(notif.id);
    this.notificaciones.update(list => list.filter(n => n.id !== notif.id));
  }

  /**
   * ¿Qué hace?: Cierra el menú de notificaciones y navega al detalle de película en modo reubicación (o a cartelera si falta `movie_id`).
   * ¿Qué necesita y qué devuelve?: Recibe: `notif` con `metadata.movie_id` opcional. Devuelve: sin retorno (`void`); dispara navegación en `Router`.
   * ¿Para qué nos sirve?: Llevar al cliente afectado por una cancelación directamente a elegir otra función usando su crédito reembolsado.
   */
  irAReubicacion(notif: any) {
    this.closeNotifMenu();
    const movieId = notif?.metadata?.movie_id;
    if (movieId) {
      this.router.navigate(['/pelicula', movieId], { queryParams: { reubicar: 'true' } });
    } else {
      this.router.navigate(['/cartelera']);
    }
  }

  /**
   * ¿Qué hace?: Cierra el menú de notificaciones y redirige a la reserva de butacas de la función liberada (o al perfil si faltan metadatos).
   * ¿Qué necesita y qué devuelve?: Recibe: `notif` con `metadata.movie_id` y `metadata.showtime_id`. Devuelve: sin retorno (`void`); ejecuta navegación en `Router`.
   * ¿Para qué nos sirve?: Dar acceso directo de compra al usuario notificado durante su ventana prioritaria de 15 minutos en la lista de espera.
   */
  irACompraWaitlist(notif: any) {
    this.closeNotifMenu();
    const movieId = notif?.metadata?.movie_id;
    const showtimeId = notif?.metadata?.showtime_id;
    if (movieId && showtimeId) {
      this.router.navigate(['/reserva', movieId], { queryParams: { showtime: showtimeId } });
    } else {
      this.router.navigate(['/perfil']);
    }
  }

  /**
   * ¿Qué hace?: Cierra el menú desplegable de notificaciones estableciendo su señal de visibilidad en falso.
   * ¿Qué necesita y qué devuelve?: Recibe: sin parámetros. Devuelve: sin retorno (`void`); asigna `false` a `isNotifMenuOpen`.
   * ¿Para qué nos sirve?: Ocultar el panel de avisos tras seleccionar una acción de redirección dentro de una notificación.
   */
  closeNotifMenu() {
    this.isNotifMenuOpen.set(false);
  }

  /**
   * ¿Qué hace?: Alterna el estado abierto/cerrado del menú de navegación responsivo en dispositivos móviles.
   * ¿Qué necesita y qué devuelve?: Recibe: estado actual de `isMobileMenuOpen`. Devuelve: sin retorno (`void`); invierte el booleano en `isMobileMenuOpen`.
   * ¿Para qué nos sirve?: Controlar la visibilidad de los enlaces del navbar al pulsar el botón hamburguesa en pantallas pequeñas.
   */
  toggleMobileMenu() {
    this.isMobileMenuOpen.update(val => !val);
  }

  /**
   * ¿Qué hace?: Cierra simultáneamente el menú móvil y el menú desplegable de notificaciones.
   * ¿Qué necesita y qué devuelve?: Recibe: sin parámetros. Devuelve: sin retorno (`void`); fija `isMobileMenuOpen` e `isNotifMenuOpen` en `false`.
   * ¿Para qué nos sirve?: Asegurar que los menús emergentes queden cerrados cada vez que el usuario hace clic en un enlace del navbar.
   */
  closeMobileMenu() {
    this.isMobileMenuOpen.set(false);
    this.isNotifMenuOpen.set(false);
  }

  /**
   * ¿Qué hace?: Cierra la sesión actual del usuario mediante `AuthService` y redirige a la ruta principal `'/'`.
   * ¿Qué necesita y qué devuelve?: Recibe: sin parámetros. Devuelve: `Promise<void>`; espera `authService.signOut()` y navega a `'/'`.
   * ¿Para qué nos sirve?: Permitir que el usuario autenticado cierre su sesión de forma segura desde el layout cliente.
   */
  async logout() {
    await this.authService.signOut();
    this.router.navigate(['/']);
  }
}

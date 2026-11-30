import { Component, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { SupabaseService } from '../../../core/services/supabase.service';
import { WaitlistService } from '../../../core/services/waitlist.service';
import { RolesService } from '../../../core/services/roles.service';
import { ToastService } from '../../../core/services/toast.service';
import { WaitlistEntry } from '../../../models/waitlist.interface';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

/**
 * ¿Qué hace?: Gestiona el perfil del cliente con puntos, crédito a favor, listas de espera activas, historial de películas vistas, reseñas y acceso admin.
 * ¿Qué necesita y qué devuelve?: Recibe: `AuthService`, `RolesService`, `SupabaseService`, `WaitlistService`, `ToastService` y `Router`. Devuelve: estado reactivo para la vista de perfil.
 * ¿Para qué nos sirve?: Concentrar la información de cuenta del usuario, seguimiento de turnos de lista de espera y calificación de películas vistas.
 */
@Component({
  selector: 'app-perfil-usuario',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './perfil-usuario.component.html',
  styleUrl: './perfil-usuario.component.css'
})
export class PerfilUsuarioComponent implements OnInit {
  authService = inject(AuthService);
  rolesService = inject(RolesService);
  private router = inject(Router);
  private supabase = inject(SupabaseService);
  private waitlistService = inject(WaitlistService);
  private toastService = inject(ToastService);

  peliculasVistas = signal<any[]>([]);
  historialPuntos = signal<any[]>([]);
  misListasEspera = signal<WaitlistEntry[]>([]);
  cargandoWaitlist = signal(false);

  // Estado para la reseña
  peliculaACalificar = signal<any>(null);
  calificacionValue = signal<number>(5);
  comentarioValue = signal<string>('');
  enviandoResena = signal(false);

  /**
   * ¿Qué hace?: Carga la configuración de roles, verifica la sesión, sincroniza puntos/crédito/rol desde `profiles` y obtiene historial y listas de espera.
   * ¿Qué necesita y qué devuelve?: Recibe: sesión mediante `authService.ensureSessionLoaded()`. Devuelve: `Promise<void>`; actualiza `usuarioActual` y dispara cargas paralelas.
   * ¿Para qué nos sirve?: Asegurar que el perfil muestre saldo reembolsado, puntos acumulados, permisos y colas vigentes al abrir la página.
   */
  async ngOnInit() {
    await this.rolesService.cargarRolesDesdeDB();
    const user = await this.authService.ensureSessionLoaded();
    if (user) {
      const { data } = await this.supabase.client.from('profiles').select('puntos, credito_saldo, role').eq('id', user.id).single();
      if (data) {
        this.authService.usuarioActual.update(u => u ? {
          ...u,
          puntos: data.puntos || 0,
          credito_saldo: data.credito_saldo || 0,
          role: data.role || u.role
        } : null);
      }
      await Promise.all([
        this.cargarHistorial(),
        this.cargarMisListasEspera()
      ]);
    }
  }

  /**
   * ¿Qué hace?: Consulta las listas de espera activas del usuario junto con su posición FIFO y los minutos restantes si tiene turno notificado.
   * ¿Qué necesita y qué devuelve?: Recibe: usuario actual desde `authService.usuarioActual()`. Devuelve: `Promise<void>`; actualiza `misListasEspera` y `cargandoWaitlist`.
   * ¿Para qué nos sirve?: Hidratar la tabla de listas de espera en el perfil para que el cliente siga su turno o entre directo a comprar en su ventana de 15 min.
   */
  async cargarMisListasEspera() {
    const user = this.authService.usuarioActual();
    if (!user) return;
    this.cargandoWaitlist.set(true);
    try {
      const listas = await this.waitlistService.obtenerListasDeUsuarioConPosicion(user.id);
      this.misListasEspera.set(listas);
    } finally {
      this.cargandoWaitlist.set(false);
    }
  }

  /**
   * ¿Qué hace?: Solicita confirmación y da de baja la inscripción del usuario en una lista de espera específica, recargando sus listas activas.
   * ¿Qué necesita y qué devuelve?: Recibe: `entry` (`WaitlistEntry` con `id` y `showtime_id`). Devuelve: `Promise<void>`; muestra toast informativo o de error y refresca la tabla.
   * ¿Para qué nos sirve?: Permitir que el usuario libere voluntariamente su lugar en la cola de espera desde su perfil.
   */
  async salirDeLista(entry: WaitlistEntry) {
    if (!confirm('¿Querés salir de esta lista de espera?')) return;
    const res = await this.waitlistService.salirDeListaEspera(entry.id, entry.showtime_id);
    if (res.ok) {
      this.toastService.info(res.mensaje);
      await this.cargarMisListasEspera();
    } else {
      this.toastService.error(res.mensaje);
    }
  }

  /**
   * ¿Qué hace?: Evalúa si el rol actual del usuario cuenta con acceso habilitado a alguna sección del panel de administración.
   * ¿Qué necesita y qué devuelve?: Recibe: `role` leído desde `authService.usuarioActual()`. Devuelve: `boolean` indicando si debe mostrarse el acceso al panel admin.
   * ¿Para qué nos sirve?: Mostrar u ocultar en el HTML del perfil el botón hacia `/admin` según roles base o roles personalizados.
   */
  tieneAccesoAdmin(): boolean {
    const rol = this.authService.usuarioActual()?.role;
    return this.rolesService.tieneAccesoAlPanelAdmin(rol);
  }

  /**
   * ¿Qué hace?: Calcula la ruta administrativa inicial permitida para el rol del usuario autenticado.
   * ¿Qué necesita y qué devuelve?: Recibe: `role` desde `authService.usuarioActual()`. Devuelve: `string[]` con el arreglo de navegación `['/admin', ruta]`.
   * ¿Para qué nos sirve?: Enlazar el botón del panel admin directamente a la primera sección autorizada para evitar redirecciones bloqueadas.
   */
  obtenerRutaInicialAdmin(): string[] {
    const rol = this.authService.usuarioActual()?.role;
    const ruta = this.rolesService.obtenerPrimeraRutaPermitida(rol);
    return ['/admin', ruta];
  }

  /**
   * ¿Qué hace?: Obtiene los tickets del usuario para listar películas únicas vistas y consulta el detalle histórico de `puntos_movimientos`.
   * ¿Qué necesita y qué devuelve?: Recibe: usuario actual desde `authService.usuarioActual()`. Devuelve: `Promise<void>`; actualiza `peliculasVistas` e `historialPuntos`.
   * ¿Para qué nos sirve?: Alimentar las tarjetas del historial de películas calificables y la tabla de movimientos de puntos en el perfil.
   */
  async cargarHistorial() {
    const user = this.authService.usuarioActual();
    if (!user) return;
    
    const { data } = await this.supabase.client
      .from('tickets')
      .select(`
        *,
        seat_reservations(
          *,
          showtimes(
            *,
            movies(*)
          )
        )
      `)
      .eq('user_id', user.id)
      .order('fecha_compra', { ascending: false });
      
    if (data) {
      const peliculasMap = new Map();
      
      for (const t of data) {
        if (t.seat_reservations && t.seat_reservations.length > 0) {
          const movie = t.seat_reservations[0].showtimes?.movies;
          if (movie && !peliculasMap.has(movie.id)) {
            peliculasMap.set(movie.id, {
              ...movie,
              ticket_fecha: t.fecha_compra
            });
          }
        }
      }
      
      this.peliculasVistas.set(Array.from(peliculasMap.values()));
    }

    const { data: puntosData } = await this.supabase.client
      .from('puntos_movimientos')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (puntosData) {
      this.historialPuntos.set(puntosData);
    }
  }

  /**
   * ¿Qué hace?: Abre el modal de calificación para una película seleccionada reiniciando la puntuación en 5 y el comentario en vacío.
   * ¿Qué necesita y qué devuelve?: Recibe: `peli` (objeto de película a calificar). Devuelve: sin retorno (`void`); actualiza `peliculaACalificar`, `calificacionValue` y `comentarioValue`.
   * ¿Para qué nos sirve?: Preparar el diálogo modal del perfil para que el usuario ingrese estrellas y comentario sobre una película que compró.
   */
  abrirCalificacion(peli: any) {
    this.peliculaACalificar.set(peli);
    this.calificacionValue.set(5);
    this.comentarioValue.set('');
  }

  /**
   * ¿Qué hace?: Cierra el modal de reseña limpiando la referencia a la película seleccionada.
   * ¿Qué necesita y qué devuelve?: Recibe: sin parámetros. Devuelve: sin retorno (`void`); establece `peliculaACalificar` en `null`.
   * ¿Para qué nos sirve?: Cancelar o finalizar el flujo de calificación en pantalla sin dejar abierto el modal.
   */
  cerrarCalificacion() {
    this.peliculaACalificar.set(null);
  }

  /**
   * ¿Qué hace?: Comprueba si el cliente ya registró una reseña para esa película e inserta en `reviews` la nueva calificación si aún no existe.
   * ¿Qué necesita y qué devuelve?: Recibe: `peliculaACalificar()`, `usuarioActual()`, `calificacionValue()` y `comentarioValue()`. Devuelve: `Promise<void>`; guarda la reseña, avisa y cierra el modal.
   * ¿Para qué nos sirve?: Impedir reseñas duplicadas por usuario y persistir valoraciones reales visibles en el detalle de la película.
   */
  async enviarCalificacion() {
    const peli = this.peliculaACalificar();
    const user = this.authService.usuarioActual();
    if (!peli || !user) return;

    this.enviandoResena.set(true);
    try {
      const { data: existingReview } = await this.supabase.client
        .from('reviews')
        .select('id')
        .eq('movie_id', peli.id)
        .eq('user_id', user.id)
        .maybeSingle();

      if (existingReview) {
        alert('Ya enviaste una reseña para esta película y no puede ser modificada.');
        this.cerrarCalificacion();
        return;
      }

      const payload = {
        movie_id: peli.id,
        user_id: user.id,
        calificacion: this.calificacionValue(),
        comentario: this.comentarioValue()
      };

      const { error } = await this.supabase.client.from('reviews').insert(payload);
      
      if (error) {
        console.error(error);
        alert('Error al enviar la reseña.');
      } else {
        alert('¡Reseña enviada con éxito!');
        this.cerrarCalificacion();
      }
    } catch (e) {
      console.error(e);
      alert('Ocurrió un error inesperado.');
    } finally {
      this.enviandoResena.set(false);
    }
  }

  /**
   * ¿Qué hace?: Cierra la sesión activa del usuario y redirige a la pantalla inicial.
   * ¿Qué necesita y qué devuelve?: Recibe: sin parámetros. Devuelve: `Promise<void>`; invoca `authService.signOut()` y navega a `'/'`.
   * ¿Para qué nos sirve?: Permitir que el cliente finalice su sesión directamente desde las acciones del perfil.
   */
  async logout() {
    await this.authService.signOut();
    this.router.navigate(['/']);
  }
}

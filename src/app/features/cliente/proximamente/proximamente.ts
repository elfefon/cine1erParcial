import { Component, inject, signal, OnInit } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SupabaseService } from '../../../core/services/supabase.service';
import { Pelicula } from '../../../models/pelicula.interface';

/**
 * ¿Qué hace?: Componente standalone que clasifica los estrenos futuros en preventas y próximos ingresos, y permite suscribirse a alertas.
 * ¿Qué necesita y qué devuelve?: Recibe: películas y showtimes desde Supabase. Devuelve: actualiza peliculasPreventa, peliculasProximamente y suscripciones.
 * ¿Para qué nos sirve?: Informar sobre futuros estrenos del cine y avisar al usuario autenticado cuando se habilite la venta anticipada.
 */
@Component({
  selector: 'app-proximamente',
  standalone: true,
  imports: [CommonModule, RouterLink, DatePipe],
  templateUrl: './proximamente.html',
  styleUrl: './proximamente.css'
})
export class ProximamenteComponent implements OnInit {
  private supabase = inject(SupabaseService);
  private auth = inject(AuthService);
  peliculasProximamente = signal<Pelicula[]>([]);
  peliculasPreventa = signal<Pelicula[]>([]);

  /**
   * ¿Qué hace?: Obtiene películas y showtimes desde Supabase, filtra estrenos futuros y los separa entre preventa y próximamente.
   * ¿Qué necesita y qué devuelve?: Recibe: sin parámetros (consulta movies y showtimes). Devuelve: Promise<void> poblando peliculasPreventa y peliculasProximamente.
   * ¿Para qué nos sirve?: Organizar la cartelera futura mostrando cuáles películas ya tienen funciones programadas para compra anticipada.
   */
  async ngOnInit() {
    const data = await this.supabase.getTableData<Pelicula>('movies');
    const hoy = new Date().toISOString().split('T')[0];
    
    // Solo películas con fecha de estreno en el futuro
    const peliculasFuturas = data.filter(p => p.fecha_estreno && p.fecha_estreno > hoy);

    // Buscar showtimes para saber cuáles tienen funciones programadas
    const { data: showtimes } = await this.supabase.client.from('showtimes').select('movie_id');
    const moviesConFunciones = new Set((showtimes || []).map(s => s.movie_id));

    const preventa = peliculasFuturas.filter(p => moviesConFunciones.has(p.id));
    const proximamente = peliculasFuturas.filter(p => !moviesConFunciones.has(p.id));

    this.peliculasPreventa.set(preventa);
    this.peliculasProximamente.set(proximamente);
  }

  /**
   * ¿Qué hace?: Verifica la sesión activa del usuario y registra su suscripción a alertas de preventa en movie_subscriptions.
   * ¿Qué necesita y qué devuelve?: Recibe: p (Pelicula) y lee auth.usuarioActual(). Devuelve: Promise<void> mostrando alerta de éxito o error.
   * ¿Para qué nos sirve?: Permitir que clientes autenticados se suscriban para recibir aviso cuando salgan a la venta entradas de un estreno.
   */
  async activarAlerta(p: Pelicula) {
    const user = this.auth.usuarioActual();
    if (!user) {
      alert('Debes iniciar sesión para activar la alerta.');
      return;
    }
    try {
      const payload = {
        movie_id: p.id,
        user_id: user.id
      };
      const { error } = await this.supabase.client.from('movie_subscriptions').upsert(payload, { onConflict: 'movie_id, user_id' });
      if (error) throw error;
      alert(`¡Listo! Te avisaremos cuando abran las preventas para "${p.nombre}".`);
    } catch (e: any) {
      alert('Error al activar alerta: ' + (e.message || 'Error desconocido'));
    }
  }
}

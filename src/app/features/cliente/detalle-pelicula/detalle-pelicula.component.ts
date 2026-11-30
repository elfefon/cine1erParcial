import { Component, inject, signal, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { SupabaseService } from '../../../core/services/supabase.service';
import { AuthService } from '../../../core/services/auth.service';
import { Pelicula } from '../../../models/pelicula.interface';

/**
 * ¿Qué hace?: Componente standalone que muestra la ficha técnica de una película, sus funciones, reseñas y promedio de calificación.
 * ¿Qué necesita y qué devuelve?: Recibe: parámetro de ruta 'id' y query 'reubicar'. Devuelve: puebla los signals de película, funciones y reseñas.
 * ¿Para qué nos sirve?: Permitir al cliente consultar información, opiniones y horarios disponibles antes de elegir butacas o reubicarse.
 */
@Component({
  selector: 'app-detalle-pelicula',
  standalone: true,
  imports: [RouterLink, CommonModule],
  templateUrl: './detalle-pelicula.component.html',
  styleUrl: './detalle-pelicula.component.css'
})
export class DetallePeliculaComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private supabase = inject(SupabaseService);
  authService = inject(AuthService);
  
  pelicula = signal<Pelicula | null>(null);
  funciones = signal<any[]>([]);
  reviews = signal<any[]>([]);
  promedioEstrellas = signal<number>(0);
  porcentajeEstrellas = signal<string>('0%');
  modoReubicacion = signal<boolean>(false);

  /**
   * ¿Qué hace?: Lee la ruta actual, consulta la película, sus funciones y reseñas en Supabase, y calcula el promedio de estrellas.
   * ¿Qué necesita y qué devuelve?: Recibe: parámetro 'id' y query param 'reubicar' desde ActivatedRoute. Devuelve: Promise<void> poblando los signals de detalle.
   * ¿Para qué nos sirve?: Cargar toda la información necesaria de la película al entrar a su vista de detalle o al iniciar una reubicación.
   */
  async ngOnInit() {
    this.modoReubicacion.set(this.route.snapshot.queryParamMap.get('reubicar') === 'true');
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      const data = await this.supabase.client
        .from('movies')
        .select('*')
        .eq('id', id)
        .single();
      
      if (data.data) {
        this.pelicula.set(data.data as Pelicula);
      }

      const dataFunciones = await this.supabase.client
        .from('showtimes')
        .select('*, rooms(nombre)')
        .eq('movie_id', id)
        .order('fecha_hora', { ascending: true });
        
      if (dataFunciones.data) {
        // Solo se ofrecen funciones que todavía no comenzaron
        const ahora = Date.now();
        this.funciones.set(dataFunciones.data.filter(f => new Date(f.fecha_hora).getTime() > ahora));
      }

      const dataReviews = await this.supabase.client
        .from('reviews')
        .select('*, profiles(nombre)')
        .eq('movie_id', id)
        .order('created_at', { ascending: false });
        
      if (dataReviews.data && dataReviews.data.length > 0) {
        this.reviews.set(dataReviews.data);
        const sum = dataReviews.data.reduce((acc, r) => acc + (r.calificacion || 0), 0);
        const avg = sum / dataReviews.data.length;
        this.promedioEstrellas.set(avg);
        this.porcentajeEstrellas.set(`${(avg / 5) * 100}%`);
      }
    }
  }
}

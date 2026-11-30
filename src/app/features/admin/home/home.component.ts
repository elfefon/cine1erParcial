import { Component, OnInit, inject, signal } from '@angular/core';
import { GraficoPeliculas } from './components.home/grafico-peliculas/grafico-peliculas/grafico-peliculas';
import { GraficoCandyComponent } from './components.home/grafico-candy/grafico-candy.component';
import { GraficoFinanzasComponent } from './components.home/grafico-finanzas/grafico-finanzas.component';
import { SupabaseService } from '../../../core/services/supabase.service';

/**
 * ¿Qué hace?: Componente principal del dashboard de administración que reúne métricas globales y gráficos estadísticos.
 * ¿Qué necesita y qué devuelve?: Inyecta SupabaseService y expone señales con recaudación diaria, total de entradas y película top.
 * ¿Para qué nos sirve?: Presentar al administrador una vista general del rendimiento comercial del cine al ingresar al panel.
 */
@Component({
  imports: [GraficoPeliculas, GraficoCandyComponent, GraficoFinanzasComponent],
  selector: 'app-home',
  styleUrl: './home.component.css',
  templateUrl: './home.component.html',
})
export class HomeComponent implements OnInit {
  private supabase = inject(SupabaseService);

  totalRecaudado = signal<number>(0);
  totalEntradas = signal<number>(0);
  peliculaMasVista = signal<string>('Cargando...');

  /**
   * ¿Qué hace?: Inicia la carga de las métricas resumidas cuando se monta el componente.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; invoca cargarMetricas de forma asíncrona y devuelve Promise<void>.
   * ¿Para qué nos sirve?: Poblar las tarjetas de indicadores clave apenas se abre el inicio de administración.
   */
  async ngOnInit() {
    await this.cargarMetricas();
  }

  /**
   * ¿Qué hace?: Consulta tickets y reservas de butacas en Supabase para calcular recaudación del día, entradas y película más vista.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; lee las tablas tickets y seat_reservations y actualiza las señales del componente (Promise<void>).
   * ¿Para qué nos sirve?: Mostrar indicadores reales y actualizados de ventas y concurrencia en la portada del dashboard.
   */
  async cargarMetricas() {
    const hoy = new Date();
    const hoyStr = hoy.toISOString().split('T')[0];

    // Total recaudado hoy
    const { data: ticketsHoy } = await this.supabase.client
      .from('tickets')
      .select('total')
      .gte('fecha_compra', hoyStr);
    
    let sumaHoy = 0;
    if (ticketsHoy) {
      sumaHoy = ticketsHoy.reduce((acc, t) => acc + (t.total || 0), 0);
    }
    this.totalRecaudado.set(sumaHoy);

    // Total entradas
    const { data: totalT } = await this.supabase.client.from('tickets').select('id', { count: 'exact' });
    this.totalEntradas.set(totalT?.length || 0);

    // Película más vista
    const { data: reservas } = await this.supabase.client
      .from('seat_reservations')
      .select(`
        showtimes(
          movies(nombre)
        )
      `);
      
    if (reservas && reservas.length > 0) {
      const counts: Record<string, number> = {};
      reservas.forEach((r: any) => {
        const movieName = r.showtimes?.movies?.nombre;
        if (movieName) {
          counts[movieName] = (counts[movieName] || 0) + 1;
        }
      });
      if (Object.keys(counts).length > 0) {
        const topPelicula = Object.keys(counts).reduce((a, b) => counts[a] > counts[b] ? a : b);
        this.peliculaMasVista.set(topPelicula);
      } else {
        this.peliculaMasVista.set('N/A');
      }
    } else {
      this.peliculaMasVista.set('N/A');
    }
  }
}

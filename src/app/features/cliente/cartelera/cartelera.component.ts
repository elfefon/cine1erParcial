import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { SupabaseService } from '../../../core/services/supabase.service';
import { Pelicula } from '../../../models/pelicula.interface';
import { RouterLink } from '@angular/router';
import { SlicePipe, CommonModule } from '@angular/common';

/**
 * ¿Qué hace?: Componente standalone que exhibe las películas en cartelera, sus rankings destacados y filtros por género.
 * ¿Qué necesita y qué devuelve?: Recibe: películas desde Supabase y géneros elegidos en signals. Devuelve: renderiza la cartelera filtrada en pantalla.
 * ¿Para qué nos sirve?: Presentar al cliente las películas actualmente estrenadas para que explore opciones y seleccione una función.
 */
@Component({
  selector: 'app-cartelera',
  standalone: true,
  imports: [RouterLink, SlicePipe, CommonModule],
  templateUrl: './cartelera.component.html',
  styleUrl: './cartelera.component.css'
})
export class CarteleraComponent implements OnInit {
  private supabase = inject(SupabaseService);
  peliculas = signal<Pelicula[]>([]);
  generosDisponibles = signal<string[]>([]);
  generosSeleccionados = signal<string[]>([]);

  /**
   * ¿Qué hace?: Filtra las películas en cartelera según los géneros seleccionados por el usuario.
   * ¿Qué necesita y qué devuelve?: Recibe: signals peliculas() y generosSeleccionados(). Devuelve: arreglo de Pelicula coincidentes o todas si no hay filtro.
   * ¿Para qué nos sirve?: Actualizar en pantalla el listado de películas visibles cada vez que cambian los filtros de género.
   */
  peliculasFiltradas = computed(() => {
    const seleccionados = this.generosSeleccionados();
    if (seleccionados.length === 0) return this.peliculas();
    
    return this.peliculas().filter(p => {
      // Si la peli tiene un array de generos y alguno coincide
      if (!p.generos || p.generos.length === 0) return false;
      return seleccionados.some(g => p.generos!.includes(g));
    });
  });

  /**
   * ¿Qué hace?: Ordena una copia de las películas activas de mayor a menor según ventas_totales y selecciona las tres primeras.
   * ¿Qué necesita y qué devuelve?: Recibe: el signal peliculas(). Devuelve: un arreglo con hasta 3 objetos Pelicula de mayor venta.
   * ¿Para qué nos sirve?: Mostrar un ranking destacado con las películas más populares de la cartelera actual.
   */
  topPeliculas = computed(() => {
    return [...this.peliculas()]
      .sort((a, b) => (b.ventas_totales || 0) - (a.ventas_totales || 0))
      .slice(0, 3);
  });

  /**
   * ¿Qué hace?: Filtra las películas en cartelera que tienen el indicador recomendada en verdadero.
   * ¿Qué necesita y qué devuelve?: Recibe: el signal peliculas(). Devuelve: un arreglo de Pelicula marcadas como recomendadas.
   * ¿Para qué nos sirve?: Nutrir la sección de títulos recomendados en la página principal de la cartelera.
   */
  recomendadasPeliculas = computed(() => {
    return this.peliculas().filter(p => p.recomendada);
  });

  /**
   * ¿Qué hace?: Carga las películas desde Supabase, conserva solo las activas ya estrenadas y construye la lista ordenada de géneros únicos.
   * ¿Qué necesita y qué devuelve?: Recibe: sin parámetros (consulta la tabla movies). Devuelve: Promise<void> actualizando peliculas y generosDisponibles.
   * ¿Para qué nos sirve?: Inicializar la cartelera con estrenos vigentes hasta la fecha actual y habilitar los botones de filtro por género.
   */
  async ngOnInit() {
    const data = await this.supabase.getTableData<Pelicula>('movies');
    const hoy = new Date().toISOString().split('T')[0];
    
    // Solo películas de cartelera (fechas <= hoy o vacías)
    const enCartelera = data.filter(p => p.activa !== false && (!p.fecha_estreno || p.fecha_estreno <= hoy));
    this.peliculas.set(enCartelera);

    // Extraer generos unicos
    const unicos = new Set<string>();
    enCartelera.forEach(p => {
      if (p.generos) {
        p.generos.forEach(g => unicos.add(g));
      }
    });
    this.generosDisponibles.set(Array.from(unicos).sort());
  }

  /**
   * ¿Qué hace?: Alterna un género en la lista de filtros activos, agregándolo si no estaba o quitándolo si ya existía.
   * ¿Qué necesita y qué devuelve?: Recibe: g (string con el nombre del género). Devuelve: void (actualiza el signal generosSeleccionados).
   * ¿Para qué nos sirve?: Permitir al cliente filtrar la cartelera combinando o desmarcando géneros con un clic.
   */
  toggleGenero(g: string) {
    const actuales = this.generosSeleccionados();
    if (actuales.includes(g)) {
      this.generosSeleccionados.set(actuales.filter(x => x !== g));
    } else {
      this.generosSeleccionados.set([...actuales, g]);
    }
  }
}

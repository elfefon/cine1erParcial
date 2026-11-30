import { Component, inject, signal } from '@angular/core';
import { SupabaseService } from '../../../../../core/services/supabase.service';
import { PeliculasStateService } from '../../services/peliculas-state.service';
import { BuscadorAutocompleteComponent } from '../../../../../shared/components/buscador-autocomplete/buscador-autocomplete.component';
import { Pelicula } from '../../../../../models/pelicula.interface';

/**
 * ¿Qué hace?: Gestiona la lista curada de hasta 10 películas recomendadas que se destacan en la página del cine.
 * ¿Qué necesita y qué devuelve?: Inyecta PeliculasStateService y SupabaseService; mantiene el signal recomendacionSeleccionada.
 * ¿Para qué nos sirve?: Permitir al administrador agregar o quitar películas de la sección de recomendaciones actualizando Supabase y el estado local.
 */
@Component({
  selector: 'app-gp-recomendaciones',
  standalone: true,
  imports: [BuscadorAutocompleteComponent],
  templateUrl: './gp-recomendaciones.html'
})
export class GpRecomendacionesComponent {
  state = inject(PeliculasStateService);
  private supabase = inject(SupabaseService);
  recomendacionSeleccionada = signal<string>('');

  /**
   * ¿Qué hace?: Verifica selección y tope de 10 recomendadas, marca la película con recomendada=true en Supabase y actualiza los signals locales.
   * ¿Qué necesita y qué devuelve?: Lee recomendacionSeleccionada y state.peliculas; devuelve Promise<void> y limpia la selección tras guardar.
   * ¿Para qué nos sirve?: Incorporar una nueva película a la grilla de recomendadas respetando el límite máximo definido para el sitio.
   */
  async agregarRecomendadaLocal() {
    const id = this.recomendacionSeleccionada();
    if (!id) { alert('Selecciona una película.'); return; }
    const p = this.state.peliculas().find(x => x.id === id);
    if (p) {
      if (this.state.recomendadasBorrador().length >= 10) { alert('Máximo 10 recomendadas.'); return; }
      const { error } = await this.supabase.client.from('movies').update({ recomendada: true }).eq('id', p.id);
      if (!error) {
        this.state.recomendadasBorrador.update(l => [...l, { ...p, recomendada: true }]);
        this.state.peliculas.update(l => l.map(x => x.id === p.id ? { ...x, recomendada: true } : x));
        this.recomendacionSeleccionada.set('');
      } else { alert(error.message); }
    }
  }

  /**
   * ¿Qué hace?: Desmarca una película poniendo recomendada=false en 'movies' de Supabase y la retira de recomendadasBorrador.
   * ¿Qué necesita y qué devuelve?: Recibe p (Pelicula a quitar); devuelve Promise<void> y actualiza los signals del estado si no hay error.
   * ¿Para qué nos sirve?: Remover títulos de la lista de recomendadas desde la vista previa manteniendo la película disponible para recomendar luego.
   */
  async quitarDeRecomendadas(p: Pelicula) {
    const { error } = await this.supabase.client.from('movies').update({ recomendada: false }).eq('id', p.id);
    if (!error) {
      this.state.recomendadasBorrador.update(l => l.filter(x => x.id !== p.id));
      this.state.peliculas.update(l => l.map(x => x.id === p.id ? { ...x, recomendada: false } : x));
    } else { alert(error.message); }
  }
}

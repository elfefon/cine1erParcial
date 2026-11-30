import { Component, inject, signal, computed } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { PeliculasStateService } from '../../services/peliculas-state.service';
import { SupabaseService } from '../../../../../core/services/supabase.service';

/**
 * ¿Qué hace?: Muestra la tabla de películas registradas con buscador, modal de edición básica y eliminación permanente del catálogo.
 * ¿Qué necesita y qué devuelve?: Inyecta PeliculasStateService, FormBuilder y SupabaseService; gestiona filtroPeliculaTabla, peliculaEditando y peliculaEditForm.
 * ¿Para qué nos sirve?: Permitir consultar, buscar, editar (título, sinopsis y duración) o eliminar películas de la base de datos.
 */
@Component({
  selector: 'app-gp-ver-peliculas',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './gp-ver-peliculas.html'
})
export class GpVerPeliculasComponent {
  state = inject(PeliculasStateService);
  private fb = inject(FormBuilder);
  private supabase = inject(SupabaseService);

  filtroPeliculaTabla = signal('');
  
  // Modal states
  peliculaEditando = signal<any | null>(null);
  
  peliculaEditForm = this.fb.nonNullable.group({
    id: [''],
    nombre: ['', Validators.required],
    sinopsis: ['', Validators.required],
    duracion_min: [0, [Validators.required, Validators.min(1)]]
  });

  /**
   * ¿Qué hace?: Filtra las películas del estado global comparando su nombre contra el texto escrito en el buscador.
   * ¿Qué necesita y qué devuelve?: Lee filtroPeliculaTabla y state.peliculas; devuelve un arreglo de Pelicula que coincide con la búsqueda.
   * ¿Para qué nos sirve?: Actualizar dinámicamente las filas renderizadas en la tabla HTML de películas registradas.
   */
  peliculasTablaFiltradas = computed(() => {
    const s = this.filtroPeliculaTabla().toLowerCase();
    if (!s) return this.state.peliculas();
    return this.state.peliculas().filter(p => p.nombre.toLowerCase().includes(s));
  });

  /**
   * ¿Qué hace?: Actualiza el signal del filtro de la tabla con el valor actual del campo de búsqueda.
   * ¿Qué necesita y qué devuelve?: Recibe e (Event del input HTML); no devuelve valor y modifica filtroPeliculaTabla.
   * ¿Para qué nos sirve?: Activar el recalculo inmediato de peliculasTablaFiltradas al buscar por título.
   */
  onBuscar(e: Event) {
    this.filtroPeliculaTabla.set((e.target as HTMLInputElement).value);
  }

  /**
   * ¿Qué hace?: Abre el modal de edición de película cargando en el formulario reactivo sus datos actuales.
   * ¿Qué necesita y qué devuelve?: Recibe p (objeto película seleccionada); no devuelve valor y actualiza peliculaEditando y peliculaEditForm.
   * ¿Para qué nos sirve?: Precargar id, título, sinopsis y duración en el modal para agilizar la edición sin perder los datos previos.
   */
  abrirModificar(p: any) {
    this.peliculaEditando.set(p);
    this.peliculaEditForm.patchValue({
      id: p.id,
      nombre: p.nombre,
      sinopsis: p.sinopsis,
      duracion_min: p.duracion_min
    });
  }

  /**
   * ¿Qué hace?: Cierra el modal de edición de película anulando el estado de película seleccionada.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; no devuelve valor y establece peliculaEditando en null.
   * ¿Para qué nos sirve?: Ocultar el diálogo modal al cancelar la edición o inmediatamente después de confirmar una modificación exitosa.
   */
  cerrarModificar() {
    this.peliculaEditando.set(null);
  }

  /**
   * ¿Qué hace?: Valida peliculaEditForm, actualiza título, sinopsis y duración en 'movies' de Supabase y refresca el estado si no hay errores.
   * ¿Qué necesita y qué devuelve?: Lee los valores de peliculaEditForm; devuelve Promise<void>, alerta si ocurre error o cierra el modal y registra 'UPDATE_MOVIE'.
   * ¿Para qué nos sirve?: Persistir las modificaciones de una película en la base de datos y mantener sincronizada la tabla administrativa.
   */
  async guardarModificacion() {
    if (this.peliculaEditForm.valid) {
      const data = this.peliculaEditForm.getRawValue();
      const { error } = await this.supabase.client.from('movies').update({
        nombre: data.nombre,
        sinopsis: data.sinopsis,
        duracion_min: data.duracion_min
      }).eq('id', data.id);
      
      if (error) {
        alert('Error al modificar la película: ' + error.message);
      } else {
        this.cerrarModificar();
        await this.state.cargarPeliculas();
        await this.state.registrarAccion('UPDATE_MOVIE');
      }
    }
  }

  /**
   * ¿Qué hace?: Pide confirmación advirtiendo el borrado en cascada de funciones y elimina permanentemente la película en Supabase.
   * ¿Qué necesita y qué devuelve?: Recibe id (string de la película a borrar); devuelve Promise<void>, alerta ante errores o recarga estado y audita 'DELETE_MOVIE'.
   * ¿Para qué nos sirve?: Dar de baja películas del catálogo limpiando el estado en memoria y registrando la acción 'DELETE_MOVIE'.
   */
  async eliminar(id: string) {
    if (confirm("¿Estás seguro de que deseas eliminar esta película permanentemente? Se eliminarán también las funciones asociadas.")) {
      const { error } = await this.supabase.client.from('movies').delete().eq('id', id);
      if (error) {
        alert("Error al eliminar la película: " + error.message);
      } else {
        await this.state.cargarPeliculas();
        await this.state.registrarAccion('DELETE_MOVIE');
      }
    }
  }
}

import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SupabaseService } from '../../../../../core/services/supabase.service';
import { PeliculasStateService } from '../../services/peliculas-state.service';
import { BuscadorAutocompleteComponent } from '../../../../../shared/components/buscador-autocomplete/buscador-autocomplete.component';

/**
 * ¿Qué hace?: Permite asociar o actualizar la URL de imagen apaisada (backdrop) para las películas en estado de próximo estreno o pre-venta.
 * ¿Qué necesita y qué devuelve?: Inyecta FormBuilder, SupabaseService y PeliculasStateService; expone el formulario reactivo preventaForm.
 * ¿Para qué nos sirve?: Configurar las imágenes panorámicas que alimentan el carrusel Hero Slider de la página principal para próximos estrenos.
 */
@Component({
  selector: 'app-gp-proximamente',
  standalone: true,
  imports: [ReactiveFormsModule, BuscadorAutocompleteComponent],
  templateUrl: './gp-proximamente.html'
})
export class GpProximamenteComponent {
  private fb = inject(FormBuilder);
  private supabase = inject(SupabaseService);
  state = inject(PeliculasStateService);

  preventaForm = this.fb.nonNullable.group({
    pelicula_id: ['', Validators.required],
    imagen_apaisada_url: ['', Validators.required]
  });

  /**
   * ¿Qué hace?: Precarga en preventaForm el identificador de la película seleccionada y su URL de imagen apaisada actual si ya existe.
   * ¿Qué necesita y qué devuelve?: Recibe id (string de la película elegida o vacío); no devuelve valor y actualiza preventaForm.
   * ¿Para qué nos sirve?: Mostrar al administrador la imagen vigente al seleccionar una película en el buscador antes de editarla.
   */
  onPeliculaSeleccionada(id: string) {
    if (id) {
      const p = this.state.peliculas().find(x => x.id === id);
      this.preventaForm.patchValue({ pelicula_id: id, imagen_apaisada_url: p?.imagen_apaisada_url || '' });
    } else {
      this.preventaForm.patchValue({ pelicula_id: '', imagen_apaisada_url: '' });
    }
  }

  /**
   * ¿Qué hace?: Valida preventaForm, actualiza 'imagen_apaisada_url' en la tabla 'movies' de Supabase y sincroniza el estado local.
   * ¿Qué necesita y qué devuelve?: Lee los valores crudos de preventaForm; devuelve Promise<void>, muestra alert de confirmación o error y resetea el form.
   * ¿Para qué nos sirve?: Guardar de inmediato la nueva imagen panorámica del estreno sin necesidad de recargar todo el catálogo desde la red.
   */
  async onSubmit() {
    if (this.preventaForm.valid) {
      const { pelicula_id, imagen_apaisada_url } = this.preventaForm.getRawValue();
      const { error } = await this.supabase.client.from('movies').update({ imagen_apaisada_url: imagen_apaisada_url.trim() }).eq('id', pelicula_id);
      if (!error) {
        this.state.peliculas.update(l => l.map(p => p.id === pelicula_id ? { ...p, imagen_apaisada_url: imagen_apaisada_url.trim() } : p));
        alert('Imagen guardada.');
        this.preventaForm.reset();
      } else { alert(error.message); }
    }
  }
}

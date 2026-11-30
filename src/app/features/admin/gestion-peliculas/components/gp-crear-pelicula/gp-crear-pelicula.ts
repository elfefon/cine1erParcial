import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SupabaseService } from '../../../../../core/services/supabase.service';
import { PeliculasStateService } from '../../services/peliculas-state.service';
import { ActivatedRoute, Router } from '@angular/router';

/**
 * ¿Qué hace?: Permite dar de alta películas mediante importación automática desde TMDB o mediante carga manual en un formulario.
 * ¿Qué necesita y qué devuelve?: Inyecta FormBuilder, SupabaseService, PeliculasStateService, Router y ActivatedRoute; gestiona peliculaForm y signals.
 * ¿Para qué nos sirve?: Incorporar nuevas películas al catálogo 'movies', incluso precargando datos desde una propuesta de cliente aceptada.
 */
@Component({
  selector: 'app-gp-crear-pelicula',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './gp-crear-pelicula.html'
})
export class GpCrearPeliculaComponent implements OnInit {
  private fb = inject(FormBuilder);
  private supabase = inject(SupabaseService);
  private state = inject(PeliculasStateService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  tmdbNombreInput = signal<string>('');
  propuestaPreCargada = signal<{ titulo: string; sinopsis: string; motivo?: string } | null>(null);

  peliculaForm = this.fb.nonNullable.group({
    nombre: ['', Validators.required],
    imagen_url: ['', Validators.required],
    sinopsis: ['', Validators.required],
    duracion_min: [120, [Validators.required, Validators.min(1)]],
    restriccion_edad: [0, [Validators.required, Validators.min(0)]],
    generos: ['', Validators.required],
    fecha_estreno: ['']
  });

  /**
   * ¿Qué hace?: Lee los query params de la ruta activa y precarga título, sinopsis y motivo si provienen de una propuesta aceptada.
   * ¿Qué necesita y qué devuelve?: Se suscribe a queryParamMap de ActivatedRoute; no devuelve valor y actualiza propuestaPreCargada, tmdbNombreInput y peliculaForm.
   * ¿Para qué nos sirve?: Agilizar el alta de una película solicitada por un cliente evitando que el administrador vuelva a tipear título y sinopsis.
   */
  ngOnInit() {
    this.route.queryParamMap.subscribe(params => {
      const titulo = params.get('titulo');
      const sinopsis = params.get('sinopsis');
      const motivo = params.get('motivo') || undefined;

      if (titulo || sinopsis) {
        this.propuestaPreCargada.set({
          titulo: titulo || '',
          sinopsis: sinopsis || '',
          motivo
        });
        this.tmdbNombreInput.set(titulo || '');
        this.peliculaForm.patchValue({
          nombre: titulo || '',
          sinopsis: sinopsis || ''
        });
      }
    });
  }

  /**
   * ¿Qué hace?: Busca e importa una película por nombre desde TMDB a través de SupabaseService y actualiza el catálogo en memoria.
   * ¿Qué necesita y qué devuelve?: Lee el signal tmdbNombreInput; devuelve Promise<void>, actualiza state.peliculas e informa resultado o error con alert.
   * ¿Para qué nos sirve?: Permitir incorporar rápidamente películas completas con metadatos oficiales de TMDB sin completar el formulario manual.
   */
  async importarDesdeTMDB() {
    const nombre = this.tmdbNombreInput().trim();
    if (!nombre) { alert('Ingresa el nombre de una película'); return; }
    try {
      const peliculaGuardada = await this.supabase.buscarEImportarPeliculaPorNombre(nombre);
      if (peliculaGuardada) {
        this.state.peliculas.update(lista => {
          const existe = lista.find(x => x.id === peliculaGuardada.id);
          return existe ? lista.map(x => x.id === peliculaGuardada.id ? peliculaGuardada : x) : [...lista, peliculaGuardada];
        });
        this.tmdbNombreInput.set('');
        alert(`Película "${peliculaGuardada.nombre}" importada exitosamente.`);
      }
    } catch (e: any) { alert(e.message || 'Error importando.'); }
  }

  /**
   * ¿Qué hace?: Valida peliculaForm, convierte géneros separados por coma en arreglo, inserta la película en Supabase y vuelve al menú.
   * ¿Qué necesita y qué devuelve?: Lee los valores de peliculaForm; devuelve Promise<void> tras guardar en 'movies', recargar estado y auditar 'CREATE_MOVIE'.
   * ¿Para qué nos sirve?: Persistir películas cargadas manualmente en la base de datos manejando errores mediante alertas al usuario.
   */
  async onSubmit() {
    if (this.peliculaForm.valid) {
      try {
        const rawValues = this.peliculaForm.getRawValue();
        const generosArray = rawValues.generos.split(',').map(g => g.trim()).filter(g => g !== '');
        const pelicula = {
          nombre: rawValues.nombre, sinopsis: rawValues.sinopsis, imagen_url: rawValues.imagen_url,
          duracion_min: rawValues.duracion_min, restriccion_edad: rawValues.restriccion_edad,
          generos: generosArray, fecha_estreno: rawValues.fecha_estreno || null
        };
        await this.supabase.insertData('movies', pelicula);
        await this.state.cargarPeliculas();
        await this.state.registrarAccion('CREATE_MOVIE');
        this.router.navigate(['/admin/peliculas/menu']);
      } catch (e: any) {
        alert(e.message || 'Error al crear la película');
      }
    }
  }
}

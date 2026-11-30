import { Component, inject, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SupabaseService } from '../../../../../core/services/supabase.service';
import { PeliculasStateService } from '../../services/peliculas-state.service';
import { Router } from '@angular/router';
import { BuscadorAutocompleteComponent } from '../../../../../shared/components/buscador-autocomplete/buscador-autocomplete.component';

/**
 * ¿Qué hace?: Administra el formulario de programación de nuevas funciones validando fechas, ventana de estreno y disponibilidad de salas.
 * ¿Qué necesita y qué devuelve?: Inyecta FormBuilder, SupabaseService, PeliculasStateService y Router; expone funcionForm e implementa OnInit.
 * ¿Para qué nos sirve?: Crear funciones en 'showtimes' asignando automáticamente una sala libre que respete duración y 30 minutos de limpieza.
 */
@Component({
  selector: 'app-gp-crear-funcion',
  standalone: true,
  imports: [ReactiveFormsModule, BuscadorAutocompleteComponent],
  templateUrl: './gp-crear-funcion.html'
})
export class GpCrearFuncionComponent implements OnInit {
  private fb = inject(FormBuilder);
  private supabase = inject(SupabaseService);
  state = inject(PeliculasStateService);
  private router = inject(Router);

  funcionForm = this.fb.nonNullable.group({
    pelicula_id: ['', Validators.required],
    horario: ['', Validators.required],
    idioma: ['', Validators.required],
    precio: [0, [Validators.required, Validators.min(0)]],
    es_preventa: [false]
  });

  /**
   * ¿Qué hace?: Hook de ciclo de vida de inicialización del componente requerido por la interfaz OnInit, actualmente sin lógica adicional.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros ni devuelve valor; queda disponible para futuras tareas de inicialización.
   * ¿Para qué nos sirve?: Cumplir el contrato OnInit del componente mientras la carga inicial depende del PeliculasStateService inyectado.
   */
  ngOnInit() {
  }

  /**
   * ¿Qué hace?: Actualiza el campo pelicula_id de funcionForm cuando el usuario elige una película en el buscador autocompletable.
   * ¿Qué necesita y qué devuelve?: Recibe id (string de la película seleccionada); no devuelve valor y parcha funcionForm.
   * ¿Para qué nos sirve?: Vincular la selección emitida por app-buscador-autocomplete con la validación del formulario reactivo.
   */
  onPelicula(id: string) { this.funcionForm.patchValue({ pelicula_id: id }); }

  /**
   * ¿Qué hace?: Valida reglas de fecha/pre-venta, busca una sala sin colisiones horarias ni de limpieza y guarda la función en Supabase.
   * ¿Qué necesita y qué devuelve?: Lee funcionForm y los signals peliculas, salas y funciones; devuelve Promise<void> e inserta en 'showtimes' si pasa.
   * ¿Para qué nos sirve?: Evitar programar funciones en el pasado, fuera de la ventana de 1 semana o con choques de sala antes de guardar y redirigir.
   */
  async onSubmit() {
    if (this.funcionForm.valid) {
      const f = this.funcionForm.getRawValue();
      const pelicula = this.state.peliculas().find(p => p.id === f.pelicula_id);
      
      const inicio = new Date(f.horario).getTime();
      const hoyMs = new Date().getTime();

      // Regla 1: No viajar al pasado
      if (inicio < hoyMs) {
        alert('Error: La fecha de la función no puede ser en el pasado.');
        return;
      }

      // Regla 2: Tope máximo 1 semana (y mínimo si es pre-venta)
      let fechaBaseMs = hoyMs;
      if (pelicula?.fecha_estreno) {
        const estrenoMs = new Date(pelicula.fecha_estreno).getTime();
        if (estrenoMs > hoyMs) {
          fechaBaseMs = estrenoMs;
          if (inicio < estrenoMs) {
            alert('Error: La función no puede programarse para ANTES de la fecha de estreno (Pre-venta).');
            return;
          }
        }
      }
      
      const maxMs = fechaBaseMs + (7 * 24 * 60 * 60 * 1000);
      if (inicio > maxMs) { 
        alert('Error: La función solo puede programarse como máximo hasta 1 semana (desde hoy o desde su estreno).'); 
        return; 
      }
      
      const fin = inicio + ((pelicula?.duracion_min || 120) * 60000);
      
      // Asignación automática de sala
      let salaAsignadaId: string | null = null;
      let salaFormato: string = '2D';

      for (const sala of this.state.salas()) {
        const enEstaSala = this.state.funciones().filter(x => x.room_id === sala.id);
        let choca = false;

        for (const ex of enEstaSala) {
          const exIni = new Date(ex.fecha_hora).getTime();
          const exFin = exIni + ((ex.movies?.duracion_min || 120) * 60000);
          if (inicio < (exFin + 1800000) && exIni < (fin + 1800000)) {
            choca = true;
            break;
          }
        }

        if (!choca) {
          salaAsignadaId = sala.id;
          salaFormato = sala.dimension || '2D';
          break; // Encontramos una sala libre
        }
      }
      
      if (!salaAsignadaId) {
        alert('Error: No hay salas disponibles en este horario (choca con otra función o no respeta los 30 min de limpieza). Por favor, elegí otro horario.');
        return;
      }
      
      const payloadFuncion: Record<string, any> = {
        movie_id: f.pelicula_id, room_id: salaAsignadaId, fecha_hora: f.horario,
        idioma: f.idioma, precio_base: f.precio, formato: salaFormato, es_preventa: f.es_preventa
      };
      try {
        await this.supabase.insertData('showtimes', payloadFuncion);
      } catch (err: any) {
        // Si la tabla showtimes todavía no tiene la columna es_preventa (PGRST204), se guarda sin ese campo
        if (err?.code === 'PGRST204' && String(err?.message).includes('es_preventa')) {
          delete payloadFuncion['es_preventa'];
          await this.supabase.insertData('showtimes', payloadFuncion);
        } else {
          console.error('Error al crear la función:', err);
          alert('No se pudo crear la función: ' + (err?.message || 'error desconocido'));
          return;
        }
      }
      await this.state.cargarFunciones();
      await this.state.registrarAccion('CREATE_SHOWTIME');
      this.router.navigate(['/admin/peliculas/menu']);
    }
  }
}

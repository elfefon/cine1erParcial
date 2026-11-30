import { Injectable, inject, signal, computed } from '@angular/core';
import { SupabaseService } from '../../../../core/services/supabase.service';
import { Pelicula } from '../../../../models/pelicula.interface';

/**
 * ¿Qué hace?: Servicio singleton de estado reactivo para películas, salas, funciones y recomendaciones del módulo de administración.
 * ¿Qué necesita y qué devuelve?: Inyecta SupabaseService; expone signals base, propiedades computed para selectores y métodos de carga y logueo.
 * ¿Para qué nos sirve?: Mantener sincronizados los catálogos de cartelera en memoria entre todos los componentes hijos de gestión de películas.
 */
@Injectable({
  providedIn: 'root'
})
export class PeliculasStateService {
  private supabase = inject(SupabaseService);

  peliculas = signal<Pelicula[]>([]);
  salas = signal<any[]>([]);
  funciones = signal<any[]>([]);

  recomendadasBorrador = signal<Pelicula[]>([]);

  /**
   * ¿Qué hace?: Inicializa el estado cargando en paralelo el catálogo de películas, las salas disponibles y las funciones programadas.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; no devuelve valor y ejecuta cargarPeliculas(), cargarSalas() y cargarFunciones().
   * ¿Para qué nos sirve?: Asegurar que todas las vistas administrativas dispongan de los datos iniciales apenas se inyecta el servicio.
   */
  constructor() {
    this.cargarPeliculas();
    this.cargarSalas();
    this.cargarFunciones();
  }

  /**
   * ¿Qué hace?: Obtiene todas las películas de la tabla 'movies' en Supabase y separa en otro signal las marcadas como recomendadas.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; devuelve Promise<void> y actualiza los signals peliculas y recomendadasBorrador.
   * ¿Para qué nos sirve?: Mantener actualizado el catálogo de películas y la lista de recomendadas tras altas, ediciones o bajas.
   */
  async cargarPeliculas() {
    const data = await this.supabase.getTableData<Pelicula>('movies');
    this.peliculas.set(data || []);
    this.recomendadasBorrador.set((data || []).filter(p => p.recomendada));
  }

  /**
   * ¿Qué hace?: Recupera el listado completo de salas del cine desde la tabla 'rooms' de Supabase.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; devuelve Promise<void> y guarda el resultado en el signal salas.
   * ¿Para qué nos sirve?: Proveer las salas y sus dimensiones (2D/3D) al algoritmo de asignación automática al crear o editar funciones.
   */
  async cargarSalas() {
    const data = await this.supabase.getTableData<any>('rooms');
    this.salas.set(data || []);
  }

  /**
   * ¿Qué hace?: Consulta la tabla 'showtimes' junto con sus relaciones 'movies' y 'rooms', registrando en consola si ocurre algún error.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; devuelve Promise<void> y actualiza el signal funciones cuando la consulta tiene éxito.
   * ¿Para qué nos sirve?: Alimentar la tabla de funciones programadas y la verificación de superposición horaria por sala.
   */
  async cargarFunciones() {
    const { data, error } = await this.supabase.client.from('showtimes').select('*, movies(*), rooms(*)');
    if (!error) {
      this.funciones.set(data || []);
    } else {
      console.error('Error cargando funciones:', error);
    }
  }

  // Computed signals
  /**
   * ¿Qué hace?: Calcula las películas del catálogo que todavía no forman parte de la lista de recomendadas.
   * ¿Qué necesita y qué devuelve?: Lee los signals peliculas y recomendadasBorrador; devuelve un arreglo de Pelicula sin duplicar recomendadas.
   * ¿Para qué nos sirve?: Evitar que el administrador seleccione una película que ya está agregada en la sección de recomendaciones.
   */
  peliculasDisponiblesParaRecomendar = computed(() => {
    return this.peliculas().filter(p => !this.recomendadasBorrador().some(r => r.id === p.id));
  });

  /**
   * ¿Qué hace?: Filtra las películas cuya fecha de estreno configurada es estrictamente posterior a la fecha actual.
   * ¿Qué necesita y qué devuelve?: Lee el signal peliculas y compara fecha_estreno contra hoy en formato ISO; devuelve un arreglo de Pelicula.
   * ¿Para qué nos sirve?: Obtener únicamente los próximos estrenos o pre-ventas elegibles para configurar imágenes panorámicas de portada.
   */
  peliculasProximamenteAdmin = computed(() => {
    const hoy = new Date().toISOString().split('T')[0];
    return this.peliculas().filter(p => p.fecha_estreno && p.fecha_estreno > hoy);
  });

  /**
   * ¿Qué hace?: Transforma las películas disponibles para recomendar al formato de opciones requerido por el buscador autocompletable.
   * ¿Qué necesita y qué devuelve?: Lee peliculasDisponiblesParaRecomendar; devuelve un arreglo de objetos con propiedades id y label.
   * ¿Para qué nos sirve?: Alimentar el componente app-buscador-autocomplete en la pantalla de gestión de recomendaciones.
   */
  opcionesRecomendadas = computed(() => 
    this.peliculasDisponiblesParaRecomendar().map(p => ({ id: p.id || '', label: p.nombre }))
  );

  /**
   * ¿Qué hace?: Convierte las películas de próximos estrenos en pares id/label consumibles por el buscador autocompletable.
   * ¿Qué necesita y qué devuelve?: Lee el signal peliculasProximamenteAdmin; devuelve un arreglo de objetos { id, label }.
   * ¿Para qué nos sirve?: Poblar el selector de películas en pre-venta dentro de la pantalla de configuración de imagen panorámica.
   */
  opcionesPreventas = computed(() => 
    this.peliculasProximamenteAdmin().map(p => ({ id: p.id || '', label: p.nombre }))
  );

  /**
   * ¿Qué hace?: Mapea la totalidad del catálogo de películas a opciones de selección con identificador y nombre visible.
   * ¿Qué necesita y qué devuelve?: Lee el signal peliculas; devuelve un arreglo de objetos { id, label } para todas las películas cargadas.
   * ¿Para qué nos sirve?: Abastecer el buscador autocompletable al programar nuevas funciones sobre cualquier película del catálogo.
   */
  opcionesGenerales = computed(() => 
    this.peliculas().map(p => ({ id: p.id || '', label: p.nombre }))
  );

  /**
   * ¿Qué hace?: Inserta en 'activity_logs' un registro de auditoría asociado a la entidad 'Pelicula' para el usuario autenticado.
   * ¿Qué necesita y qué devuelve?: Recibe tipo (código de la operación ejecutada); devuelve Promise<void> si existe sesión de usuario activa.
   * ¿Para qué nos sirve?: Registrar trazabilidad de altas, modificaciones, eliminaciones y cambios en funciones o películas.
   */
  async registrarAccion(tipo: string) {
    const user = await this.supabase.auth.getUser();
    if (user.data.user) {
      await this.supabase.insertData('activity_logs', {
        accion: tipo,
        entidad_afectada: 'Pelicula',
        user_id: user.data.user.id
      });
    }
  }
}

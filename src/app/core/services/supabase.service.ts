import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';

/**
 * ¿Qué hace?: Encapsula el cliente único de Supabase y provee operaciones genéricas CRUD e importación de películas desde TMDB.
 * ¿Qué necesita y qué devuelve?: Utiliza environment.supabaseUrl, environment.supabaseKey y environment.tmbd_key; expone client, auth y métodos asíncronos de datos.
 * ¿Para qué nos sirve?: Para centralizar el acceso a la base de datos y autenticación en un singleton compartido por todos los servicios de la aplicación.
 */
@Injectable({
  providedIn: 'root',
})
export class SupabaseService {
  private readonly _supabase: SupabaseClient;

  /**
   * ¿Qué hace?: Inicializa la instancia única del cliente de Supabase con las credenciales del entorno activo.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros y lee environment; asigna _supabase y devuelve la instancia del servicio.
   * ¿Para qué nos sirve?: Para establecer una única conexión reutilizable desde el arranque sin duplicar clientes ni listeners de sesión.
   */
  constructor() {
    this._supabase = createClient(environment.supabaseUrl, environment.supabaseKey);
  }

  /**
   * ¿Qué hace?: Expone el cliente subyacente de Supabase para consultas específicas, joins y llamadas RPC.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; devuelve la propiedad privada _supabase tipada como SupabaseClient.
   * ¿Para qué nos sirve?: Para permitir que los demás servicios ejecuten operaciones avanzadas sobre tablas y funciones SQL de Postgres.
   */
  get client(): SupabaseClient {
    return this._supabase;
  }

  /**
   * ¿Qué hace?: Expone el módulo de autenticación del cliente Supabase para gestionar login, registro y usuario actual.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; devuelve el objeto _supabase.auth.
   * ¿Para qué nos sirve?: Para desacoplar el acceso a Supabase Auth desde AuthService y los servicios que auditan o validan al usuario conectado.
   */
  get auth() {
    return this._supabase.auth;
  }
  
  //==================================================
  //     Métodos extraccion de peliculas de bdd
  //==================================================

  /*poblacion de datos en bdd (buscar lista en tmbd)
  
  public async poblarBaseDeDatos() {
  console.log("Iniciando la carga de 100 películas populares...");
  
  try {
    // Un bucle para traer las páginas 1, 2, 3, 4 y 5 (20 películas por página)
    for (let page = 1; page <= 5; page++) {
      // Reemplaza TU_API_KEY por tu variable real
      const url = `https://api.themoviedb.org/3/movie/popular?api_key=${environment.tmbd_key}&language=es-ES&page=${page}`;
      
      const response = await fetch(url);
      const data = await response.json();

      // Recorremos las 20 películas de la página actual
      for (const movieList of data.results) {
        // Reutilizamos tu método actual pasándole el ID
        // Esto traerá la duración, restricción de edad y la insertará en Supabase
        await this.importarPelicula(movieList.id);
      }
      
      console.log(`✅ Página ${page} procesada (20 películas).`);
    }
    
    console.log("🎉 ¡Las 100 películas se cargaron exitosamente en Supabase!");

  } catch (error: any) {
    console.error("❌ Error en el proceso masivo:", error.message);
  }
}
*/

  /*funcion para poblar seccion PROXIMAMENTE
  async poblarProximosEstrenos() {
    const tmdbApiKey = environment.tmbd_key; 

   // Obtenemos el año actual dinámicamente y seteamos la fecha al 1 de noviembre
    const anioActual = new Date().getFullYear();
    const fechaInicio = `${anioActual}-11-01`;

    const tmdbGenres: { [key: number]: string } = {
      28: 'Acción', 12: 'Aventura', 16: 'Animación', 35: 'Comedia', 80: 'Crimen',
      99: 'Documental', 18: 'Drama', 10751: 'Familia', 14: 'Fantasía', 36: 'Historia',
      27: 'Terror', 10402: 'Música', 9648: 'Misterio', 10749: 'Romance', 
      878: 'Ciencia ficción', 10770: 'Película de TV', 53: 'Suspense', 
      10752: 'Bélica', 37: 'Western'
    };

    try {
      let upcomingMovies: any[] = [];
      
      // Pedimos 3 páginas para tener un buen margen después de filtrar duplicados
      for (let page = 1; page <= 3; page++) {
        // Usamos discover/movie ordenado por fecha ascendente a partir del 1 de noviembre
        const url = `https://api.themoviedb.org/3/discover/movie?language=es-ES&primary_release_date.gte=${fechaInicio}&sort_by=primary_release_date.asc&page=${page}&api_key=${tmdbApiKey}`;
        
        const response = await fetch(url, {
          method: 'GET',
          headers: {
            accept: 'application/json'
          }
        });
        const data = await response.json();
        
        if (data && data.results) {
          upcomingMovies = upcomingMovies.concat(data.results);
        } else {
          console.warn(`Error en la página ${page} de TMDB. Respuesta:`, data);
        }
      }

      if (upcomingMovies.length === 0) {
        console.error('No se pudo obtener ninguna película de TMDB. Abortando inserción.');
        return;
      }

      // Obtener películas existentes de tu base de datos para no duplicar
      const peliculasExistentes = await this.getTableData('movies');
      const nombresExistentes = peliculasExistentes.map((p: any) => p.nombre);

      // Filtrar las que ya existen en tu base de datos
      let peliculasAInsertar = upcomingMovies.filter(
        movie => movie && movie.title && !nombresExistentes.includes(movie.title)
      );

      // REGLA: Cortar el array para insertar SOLO LAS PRIMERAS 20
      peliculasAInsertar = peliculasAInsertar.slice(0, 20);

      if (peliculasAInsertar.length === 0) {
        console.log('Las primeras 20 películas de noviembre en adelante ya están en la base de datos.');
        return;
      }

      // Mapear al esquema de Supabase
      const moviesToInsert = peliculasAInsertar.map(movie => {
        const generosReales = movie.genre_ids 
          ? movie.genre_ids.map((id: number) => tmdbGenres[id]).filter(Boolean)
          : [];

        return {
          nombre: movie.title,
          sinopsis: movie.overview || 'Sinopsis no disponible',
          duracion_min: 120, // Promedio estipulado
          imagen_url: movie.poster_path ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` : null,
          restriccion_edad: movie.adult ? 18 : 0, 
          generos: generosReales.length > 0 ? generosReales : ['Género no disponible'],
          fecha_estreno: movie.release_date
        };
      });

      // Insertar el bloque limpio en Supabase
      const { data, error } = await this._supabase.from('movies').insert(moviesToInsert);
      
      if (error) throw error;
      
      console.log(`¡Éxito! Se insertaron ${moviesToInsert.length} nuevas películas a partir de noviembre.`);

    } catch (error) {
      console.error('Error inesperado poblando las películas:', error);
    }
  }
    
*/

  // Función para calcular la edad
  /**
   * ¿Qué hace?: Traduce la certificación estadounidense (US) de TMDB en una restricción de edad mínima numérica.
   * ¿Qué necesita y qué devuelve?: Recibe releaseDates (any) de la respuesta TMDB; devuelve number (0 para G/PG o sin dato, 13 para PG-13, 18 para R/NC-17).
   * ¿Para qué nos sirve?: Para guardar un entero estandarizado en restriccion_edad y validar luego la edad mínima del comprador en cartelera.
   */
  private obtenerRestriccionEdad(releaseDates: any): number {
    if (!releaseDates || !releaseDates.results) return 0;
    const usRelease = releaseDates.results.find((r: any) => r.iso_3166_1 === 'US');
    if (usRelease) {
      const certObj = usRelease.release_dates.find((d: any) => d.certification !== '');
      const certUS = certObj ? certObj.certification : '';
      if (['G', 'PG'].includes(certUS)) return 0;
      if (certUS === 'PG-13') return 13;
      if (['R', 'NC-17'].includes(certUS)) return 18;
    }
    return 0; 
  }

  // importación de peliculas por nombre
  /**
   * ¿Qué hace?: Busca una película por nombre en la tabla local movies y, si no existe, la consulta en TMDB e importa la primera coincidencia.
   * ¿Qué necesita y qué devuelve?: Recibe nombre (string); devuelve la fila existente o recién creada en movies, o lanza error si TMDB no arroja resultados.
   * ¿Para qué nos sirve?: Para incorporar películas nuevas desde TMDB por título evitando duplicados en la base de datos del cine.
   */
  public async buscarEImportarPeliculaPorNombre(nombre: string) {
    try {
      // 1. Verificar si ya existe localmente
      const { data: existentes, error: errLocal } = await this._supabase
        .from('movies')
        .select('*')
        .ilike('nombre', nombre.trim());
        
      if (existentes && existentes.length > 0) {
        // Retornamos la local para no duplicar
        return existentes[0];
      }

      // 2. Si no existe, buscamos en TMDB
      const searchUrl = `https://api.themoviedb.org/3/search/movie?api_key=${environment.tmbd_key}&language=es-ES&query=${encodeURIComponent(nombre)}`;
      const searchResponse = await fetch(searchUrl);
      if (!searchResponse.ok) throw new Error(`Error de TMDB al buscar: ${searchResponse.status}`);
      const searchData = await searchResponse.json();

      if (!searchData.results || searchData.results.length === 0) {
        throw new Error('No se encontraron películas con ese nombre en TMDB.');
      }

      // Tomamos la primera película de los resultados de búsqueda
      const tmdbId = searchData.results[0].id;
      return await this.importarPelicula(tmdbId);
    } catch (error: any) {
      console.error("Error buscando/importando la película:", error.message);
      throw error;
    }
  }

  // importación de peliculas por id
  /**
   * ¿Qué hace?: Descarga la ficha completa y certificaciones de una película en TMDB por su ID y la inserta en la tabla movies.
   * ¿Qué necesita y qué devuelve?: Recibe tmdbId (number); devuelve el registro guardado en Supabase o undefined si se captura un error.
   * ¿Para qué nos sirve?: Para poblar sinopsis, duración, póster, géneros, fecha de estreno y restricción etaria al importar películas desde TMDB.
   */
  public async importarPelicula(tmdbId: number) {
  try {
    const url = `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${environment.tmbd_key}&language=es-ES&append_to_response=release_dates`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Error de TMDB: ${response.status}`);
    const data = await response.json();

    const nuevaPelicula = {
      nombre: data.title,
      sinopsis: data.overview,
      duracion_min: data.runtime || 0,
      imagen_url: data.poster_path ? `https://image.tmdb.org/t/p/w500${data.poster_path}` : null,
      restriccion_edad: this.obtenerRestriccionEdad(data.release_dates),
      generos: data.genres ? data.genres.map((g: any) => g.name) : [],
      fecha_estreno: data.release_date || null
    };

    const { data: peliculaGuardada, error } = await this._supabase
      .from('movies')
      .insert([nuevaPelicula])
      .select();

    if (error) throw error;
    
    console.log(`Éxito: "${peliculaGuardada[0].nombre}" guardada en tu Supabase con ID:`, peliculaGuardada[0].id);
    return peliculaGuardada[0];

  } catch (error:any) {
    console.error("Error importando la película:", error.message);
  }
}

  //==================================================
  //              Métodos genéricos
  //==================================================

  /**
   * ¿Qué hace?: Consulta registros de una tabla aplicando filtros exactos opcionales y restricción automática por usuario en tablas sensibles.
   * ¿Qué necesita y qué devuelve?: Recibe table (string) y filters (Record<string, any> opcional); devuelve Promise<T[]> con las filas o lanza error.
   * ¿Para qué nos sirve?: Para estandarizar lecturas genéricas asegurando que clientes y empleados solo accedan a sus propios tickets, reservas o perfil.
   */
  async getTableData<T>(table: string, filters?: Record<string, any>): Promise<T[]> {
    let query = this._supabase.from(table).select('*');
    
    // Filtro obligatorio para tablas de usuario si se requiere
    const userTables = ['tickets', 'ticket_candy_items', 'seat_reservations', 'profiles'];
    if (userTables.includes(table)) {
      const { data: { user } } = await this._supabase.auth.getUser();
      if (user) {
        // Obtenemos rol para ver si es admin
        const { data: profile } = await this._supabase.from('profiles').select('role').eq('id', user.id).single();
        const roleName = (profile?.role || 'cliente').toLowerCase();
        if (!profile || roleName === 'cliente' || roleName === 'empleado') {
          if (table === 'profiles') {
            query = query.eq('id', user.id);
          } else {
            query = query.eq('user_id', user.id);
          }
        }
      }
    }

    if (filters) {
      for (const [key, value] of Object.entries(filters)) {
        query = query.eq(key, value);
      }
    }
    
    const { data, error } = await query;
    if (error) throw error;
    return data as T[];
  }

  /**
   * ¿Qué hace?: Inserta una fila en la tabla indicada de Supabase y devuelve el registro recién creado.
   * ¿Qué necesita y qué devuelve?: Recibe table (string) y payload (any); devuelve Promise<T> con el objeto persistido o lanza error.
   * ¿Para qué nos sirve?: Para simplificar operaciones de alta CRUD genéricas obteniendo de inmediato el registro con su ID generado.
   */
  async insertData<T>(table: string, payload: any): Promise<T> {
    const { data, error } = await this._supabase.from(table).insert(payload).select().single();
    if (error) throw error;
    return data as T;
  }
  
  /**
   * ¿Qué hace?: Actualiza los campos indicados de un registro identificado por su id en la tabla especificada.
   * ¿Qué necesita y qué devuelve?: Recibe table (string), id (string) y payload (any); devuelve Promise<T> con la fila actualizada o lanza error.
   * ¿Para qué nos sirve?: Para unificar ediciones administrativas en tablas de Supabase devolviendo el estado confirmado por la base.
   */
  async updateData<T>(table: string, id: string, payload: any): Promise<T> {
    const { data, error } = await this._supabase.from(table).update(payload).eq('id', id).select().single();
    if (error) throw error;
    return data as T;
  }
  
  /**
   * ¿Qué hace?: Ejecuta un borrado lógico actualizando la columna activo a false para el registro con el id indicado.
   * ¿Qué necesita y qué devuelve?: Recibe table (string) e id (string); devuelve Promise<void> o lanza error si falla la consulta.
   * ¿Para qué nos sirve?: Para desactivar funciones, salas, películas o combos sin romper integridad referencial con tickets e historial previo.
   */
  async deleteData(table: string, id: string): Promise<void> {
    // Borrado lógico
    const { error } = await this._supabase.from(table).update({ activo: false }).eq('id', id);
    if (error) throw error;
  }
}

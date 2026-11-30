/**
 * ¿Qué hace?: Representa una película de cartelera o próximos estrenos con sus metadatos comerciales y visuales.
 * ¿Qué necesita y qué devuelve?: Incluye `nombre`, `sinopsis`, `imagen_url` y propiedades opcionales (`duracion_min`, `generos`, `activa`, `recomendada`, etc.); solo tipado.
 * ¿Para qué nos sirve?: Tipar respuestas de la tabla de películas en Supabase y renderizar fichas, carruseles y formularios de administración en HTML.
 */
export interface Pelicula {
  id?: string;
  nombre: string;
  sinopsis: string;
  imagen_url: string;
  imagen_apaisada_url?: string;
  activa?: boolean;
  duracion_min?: number;
  restriccion_edad?: number;
  generos?: string[];
  fecha_estreno?: string;
  ventas_totales?: number;
  recomendada?: boolean;
}

/**
 * ¿Qué hace?: Modela una entrada en la lista de espera de una función, junto con su estado, tiempo restante y relaciones anidadas.
 * ¿Qué necesita y qué devuelve?: Define `showtime_id`, `user_id`, `estado`, fechas de notificación/expiración y subobjetos opcionales `showtimes` y `profiles`; solo tipado.
 * ¿Para qué nos sirve?: Tipar las consultas con joins de Supabase para informar al cliente su posición en fila y ventanas de compra disponibles.
 */
export interface WaitlistEntry {
  id?: string;
  showtime_id: string;
  user_id: string;
  estado: 'esperando' | 'en_espera' | 'notificado' | 'comprado' | 'expirado' | 'cancelado';
  notificado_at?: string | null;
  expira_at?: string | null;
  created_at?: string;
  posicion?: number;
  minutos_restantes?: number;
  showtimes?: {
    id: string;
    movie_id: string;
    room_id: string;
    fecha_hora: string;
    idioma?: string;
    formato?: string;
    movies?: {
      id: string;
      nombre: string;
      imagen_url?: string;
    };
    rooms?: {
      nombre: string;
    };
  };
  profiles?: {
    nombre?: string;
    email?: string;
  };
}

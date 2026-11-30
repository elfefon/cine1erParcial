/**
 * ¿Qué hace?: Modela una propuesta de película sugerida por un cliente junto con su estado de revisión y datos del autor.
 * ¿Qué necesita y qué devuelve?: Define `user_id`, `titulo`, `descripcion`, `motivo`, `estado` (`'pendiente' | 'aceptada' | 'rechazada'`) y `profiles`; no tiene lógica ejecutable.
 * ¿Para qué nos sirve?: Tipar el alta de sugerencias de usuarios y su evaluación o cambio de estado en el panel de administración.
 */
export interface PropuestaPelicula {
  id?: string;
  user_id: string;
  titulo: string;
  descripcion: string;
  motivo: string;
  estado: 'pendiente' | 'aceptada' | 'rechazada';
  created_at?: string;
  profiles?: {
    nombre?: string;
    email?: string;
  };
}

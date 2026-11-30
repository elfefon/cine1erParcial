/**
 * ¿Qué hace?: Modela un registro de auditoría del sistema junto con los datos básicos opcionales del perfil que ejecutó la acción.
 * ¿Qué necesita y qué devuelve?: Define `user_id`, `accion`, `entidad_afectada`, marcas de tiempo y `profiles`; es un contrato de tipos sin ejecución.
 * ¿Para qué nos sirve?: Tipar las respuestas de la tabla `activity_logs` de Supabase y mostrarlas en el historial administrativo.
 */
export interface Accion {
  id?: string;
  user_id: string;
  accion: string;
  entidad_afectada: string;
  fecha_hora?: string;
  created_at?: string;
  profiles?: {
    nombre: string;
    role?: string;
    rol?: string;
  };
}

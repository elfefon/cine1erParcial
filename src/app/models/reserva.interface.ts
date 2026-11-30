/**
 * ¿Qué hace?: Describe los datos principales de una reserva realizada por un usuario para una película.
 * ¿Qué necesita y qué devuelve?: Agrupa `usuario_id`, `pelicula_id`, `butacas`, `combos`, `total`, `fecha` e `id` opcional; solo define estructura de tipos.
 * ¿Para qué nos sirve?: Tipar registros de reservas al generar compras, consultar historiales y renderizar detalles de entradas en la app.
 */
export interface Reserva {
  id?: string;
  usuario_id: string;
  pelicula_id: string;
  butacas: string[];
  combos: any[];
  total: number;
  fecha: string;
}

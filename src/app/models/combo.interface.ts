/**
 * ¿Qué hace?: Define la estructura de un producto o combo del Candy Bar con su precio, descripción, puntos y elementos incluidos.
 * ¿Qué necesita y qué devuelve?: Exige `nombre` y `precio` y contempla campos opcionales como `costo_puntos` o `productos_incluidos`; solo define tipos.
 * ¿Para qué nos sirve?: Tipar los ítems de dulcería consultados en Supabase y mostrarlos en la tienda de Candy Bar, carrito y gestión administrativa.
 */
export interface Combo {
  id?: string;
  nombre: string;
  precio: number;
  descripcion?: string;
  categoria?: string;
  costo_puntos?: number;
  imagen_url?: string;
  productos_incluidos?: any[];
}

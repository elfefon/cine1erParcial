import { Injectable, signal, computed, effect } from '@angular/core';

/**
 * ¿Qué hace?: Define la estructura de un grupo de entradas seleccionadas para una función dentro del carrito de compras.
 * ¿Qué necesita y qué devuelve?: Incluye `id_funcion`, `pelicula_nombre`, `butacas`, `precioButaca`, `precioTotal` y metadatos opcionales (`funcion_raw`, `pelicula_raw`); solo tipado.
 * ¿Para qué nos sirve?: Representar los tickets agregados desde la reserva de butacas para mostrarlos en el carrito y procesarlos al confirmar el pago.
 */
export interface CartTicket {
  id_funcion: string;
  pelicula_nombre: string;
  butacas: string[];
  precioButaca: number;
  precioTotal: number;
  funcion_raw?: any;
  pelicula_raw?: any;
}

/**
 * ¿Qué hace?: Modela un ítem de dulcería (producto o combo) y su cantidad seleccionada dentro del carrito.
 * ¿Qué necesita y qué devuelve?: Contiene `producto` y `cantidad`; es una interfaz de tipado puro sin comportamiento ejecutable.
 * ¿Para qué nos sirve?: Estructurar los productos de Candy Bar agregados por el usuario para calcular subtotales y enviarlos en la compra.
 */
export interface CartCandy {
  producto: any;
  cantidad: number;
}

/**
 * ¿Qué hace?: Servicio global que administra los signals del carrito (`tickets` y `candy`), sus totales calculados y la sincronización con `localStorage`.
 * ¿Qué necesita y qué devuelve?: Mantiene estado reactivo en memoria persistido en `cineutn_cart_tickets` y `cineutn_cart_candy`; expone métodos CRUD sobre el carrito.
 * ¿Para qué nos sirve?: Conservar las entradas y combos elegidos entre vistas o recargas de página hasta finalizar o vaciar la compra.
 */
@Injectable({
  providedIn: 'root'
})
export class CartService {
  tickets = signal<CartTicket[]>([]);
  candy = signal<CartCandy[]>([]);

  /**
   * ¿Qué hace?: Señal computada que suma la propiedad `precioTotal` de todos los bloques de entradas en `tickets`.
   * ¿Qué necesita y qué devuelve?: Lee `this.tickets()`; devuelve un `number` reactivo con el subtotal de entradas.
   * ¿Para qué nos sirve?: Plasmar en el HTML del carrito el importe acumulado por butacas sin cálculos manuales en el componente.
   */
  totalTickets = computed(() => this.tickets().reduce((sum, t) => sum + t.precioTotal, 0));

  /**
   * ¿Qué hace?: Señal computada que suma el importe `producto.precio * cantidad` de todos los ítems en `candy`.
   * ¿Qué necesita y qué devuelve?: Lee `this.candy()`; devuelve un `number` reactivo con el subtotal de dulcería.
   * ¿Para qué nos sirve?: Mostrar en la vista del carrito el costo acumulado de combos y productos del Candy Bar en tiempo real.
   */
  totalCandy = computed(() => this.candy().reduce((sum, c) => sum + (c.producto.precio * c.cantidad), 0));

  /**
   * ¿Qué hace?: Señal computada que suma los subtotales `totalTickets()` y `totalCandy()`.
   * ¿Qué necesita y qué devuelve?: Depende de ambos signals computados; devuelve un `number` con el total general del carrito.
   * ¿Para qué nos sirve?: Mostrar el monto total a abonar en el resumen del carrito y utilizarlo como base en el proceso de checkout.
   */
  totalGeneral = computed(() => this.totalTickets() + this.totalCandy());

  /**
   * ¿Qué hace?: Restaura el carrito guardado en `localStorage` al instanciar el servicio y registra un `effect` para persistir cada cambio posterior.
   * ¿Qué necesita y qué devuelve?: Lee y escribe las claves `cineutn_cart_tickets` y `cineutn_cart_candy` en `localStorage`; no devuelve valor.
   * ¿Para qué nos sirve?: Evitar la pérdida de entradas y combos seleccionados cuando el usuario navega o recarga el navegador.
   */
  constructor() {
    // Restaurar desde localStorage si existe
    const savedTickets = localStorage.getItem('cineutn_cart_tickets');
    const savedCandy = localStorage.getItem('cineutn_cart_candy');
    
    if (savedTickets) {
      try { this.tickets.set(JSON.parse(savedTickets)); } catch (e) {}
    }
    if (savedCandy) {
      try { this.candy.set(JSON.parse(savedCandy)); } catch (e) {}
    }

    // Efecto para sincronizar con localStorage cuando los signals cambian
    effect(() => {
      localStorage.setItem('cineutn_cart_tickets', JSON.stringify(this.tickets()));
      localStorage.setItem('cineutn_cart_candy', JSON.stringify(this.candy()));
    });
  }

  /**
   * ¿Qué hace?: Agrega un nuevo bloque de entradas al listado reactivo `tickets`.
   * ¿Qué necesita y qué devuelve?: Recibe `ticket: CartTicket`; no devuelve valor y actualiza `tickets` disparando la persistencia automática.
   * ¿Para qué nos sirve?: Incorporar al carrito las butacas seleccionadas al confirmar una función en la pantalla de reserva.
   */
  addTickets(ticket: CartTicket) {
    this.tickets.update(t => [...t, ticket]);
  }

  /**
   * ¿Qué hace?: Elimina del carrito el bloque de entradas ubicado en el índice especificado.
   * ¿Qué necesita y qué devuelve?: Recibe `index: number`; no devuelve valor y filtra el signal `tickets` excluyendo esa posición.
   * ¿Para qué nos sirve?: Permitir al cliente descartar una reserva de entradas específica desde el resumen del carrito.
   */
  removeTickets(index: number) {
    this.tickets.update(t => t.filter((_, i) => i !== index));
  }

  /**
   * ¿Qué hace?: Añade un producto o combo a `candy`, o incrementa su cantidad si ya existe otro con el mismo `producto.id`.
   * ¿Qué necesita y qué devuelve?: Recibe `producto: any` y `cantidad: number` (por defecto `1`); no devuelve valor y actualiza `candy`.
   * ¿Para qué nos sirve?: Consolidar unidades repetidas de Candy Bar en una sola línea del carrito al agregar desde la tienda.
   */
  addCandy(producto: any, cantidad: number = 1) {
    this.candy.update(c => {
      const existingIndex = c.findIndex(item => item.producto.id === producto.id);
      if (existingIndex > -1) {
        const copy = [...c];
        copy[existingIndex].cantidad += cantidad;
        return copy;
      } else {
        return [...c, { producto, cantidad }];
      }
    });
  }

  /**
   * ¿Qué hace?: Quita del carrito el ítem de dulcería cuyo `producto.id` coincida con el parámetro recibido.
   * ¿Qué necesita y qué devuelve?: Recibe `productoId: string`; no devuelve valor y actualiza el signal `candy`.
   * ¿Para qué nos sirve?: Permitir eliminar por completo un producto o combo desde la vista del carrito.
   */
  removeCandy(productoId: string) {
    this.candy.update(c => c.filter(item => item.producto.id !== productoId));
  }

  /**
   * ¿Qué hace?: Actualiza la cantidad de un producto de dulcería o lo elimina del carrito si la nueva cantidad es menor o igual a cero.
   * ¿Qué necesita y qué devuelve?: Recibe `productoId: string` y `cantidad: number`; no devuelve valor y actualiza el signal `candy`.
   * ¿Para qué nos sirve?: Ajustar cantidades desde los controles de suma o resta del carrito manteniendo totales consistentes.
   */
  updateCandyQuantity(productoId: string, cantidad: number) {
    if (cantidad <= 0) {
      this.removeCandy(productoId);
      return;
    }
    this.candy.update(c => {
      const copy = [...c];
      const index = copy.findIndex(item => item.producto.id === productoId);
      if (index > -1) {
        copy[index].cantidad = cantidad;
      }
      return copy;
    });
  }

  /**
   * ¿Qué hace?: Reinicia ambos signals del carrito (`tickets` y `candy`) a arreglos vacíos.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; no devuelve valor y deja el carrito y su respaldo en `localStorage` vacíos.
   * ¿Para qué nos sirve?: Limpiar el pedido luego de confirmar una compra exitosa o cuando el usuario decide vaciar el carrito.
   */
  clearCart() {
    this.tickets.set([]);
    this.candy.set([]);
  }
}

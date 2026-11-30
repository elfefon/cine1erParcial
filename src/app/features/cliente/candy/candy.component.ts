import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SupabaseService } from '../../../core/services/supabase.service';
import { CartService } from '../../../core/services/cart.service';

/**
 * ¿Qué hace?: Componente standalone del Candy Bar que carga productos desde Supabase, aplica filtros y permite agregarlos al carrito.
 * ¿Qué necesita y qué devuelve?: Recibe: estado del catálogo y filtros del usuario en signals. Devuelve: actualiza el catálogo filtrado y el carrito.
 * ¿Para qué nos sirve?: Mostrar combos y productos individuales disponibles para que el cliente los sume junto a sus entradas de cine.
 */
@Component({
  selector: 'app-candy',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './candy.component.html',
  styleUrl: './candy.component.css'
})
export class CandyComponent implements OnInit {
  private supabase = inject(SupabaseService);
  private cart = inject(CartService);

  productosRaw = signal<any[]>([]);
  
  filtroBusqueda = signal<string>('');
  filtroCategoria = signal<string>('todos'); // 'todos', 'combo', 'Bebida', 'Snack', etc.

  // Filtros dinámicos basados en los datos (excluyendo "Combo" si está como categoría porque lo manejamos por nombre)
  /**
   * ¿Qué hace?: Obtiene las categorías únicas presentes en los productos cargados, excluyendo la categoría 'Combo'.
   * ¿Qué necesita y qué devuelve?: Recibe: el arreglo reactivo productosRaw(). Devuelve: un arreglo de strings con categorías no vacías.
   * ¿Para qué nos sirve?: Generar dinámicamente los filtros por categoría disponibles en la interfaz del Candy Bar.
   */
  categoriasDisponibles = computed(() => {
    const cats = new Set(this.productosRaw().map(p => p.categoria));
    cats.delete('Combo'); // We handle combo specifically via name
    return Array.from(cats).filter(c => c);
  });

  /**
   * ¿Qué hace?: Hook del ciclo de vida que inicializa el componente disparando la carga de productos del Candy Bar.
   * ¿Qué necesita y qué devuelve?: Recibe: sin parámetros. Devuelve: Promise<void> al finalizar cargarProductos().
   * ¿Para qué nos sirve?: Garantizar que el catálogo de combos y snacks se obtenga desde Supabase apenas se abre la pantalla.
   */
  async ngOnInit() {
    await this.cargarProductos();
  }

  /**
   * ¿Qué hace?: Consulta todos los productos de la tabla candy_products en Supabase y actualiza el signal productosRaw.
   * ¿Qué necesita y qué devuelve?: Recibe: sin parámetros (usa SupabaseService). Devuelve: Promise<void> cargando los ítems si existen datos.
   * ¿Para qué nos sirve?: Traer el catálogo actualizado de productos del Candy Bar desde la base de datos.
   */
  async cargarProductos() {
    const data = await this.supabase.getTableData<any>('candy_products');
    if (data) {
      this.productosRaw.set(data);
    }
  }

  // Carrusel de Recomendados (Combos)
  /**
   * ¿Qué hace?: Filtra y limita a un máximo de cinco los productos cuyo nombre comienza con 'combo' (sin distinguir mayúsculas).
   * ¿Qué necesita y qué devuelve?: Recibe: el signal productosRaw(). Devuelve: un arreglo con hasta 5 productos tipo combo.
   * ¿Para qué nos sirve?: Alimentar el carrusel de combos recomendados destacado en la pantalla de Candy Bar.
   */
  combosRecomendados = computed(() => {
    return this.productosRaw().filter(p => p.nombre.toLowerCase().startsWith('combo')).slice(0, 5);
  });

  /**
   * ¿Qué hace?: Obtiene todos los productos del catálogo cuyo nombre comienza con 'combo'.
   * ¿Qué necesita y qué devuelve?: Recibe: el signal productosRaw(). Devuelve: un arreglo con la lista completa de combos disponibles.
   * ¿Para qué nos sirve?: Mostrar la sección completa de combos promocionales ofrecidos en el Candy Bar.
   */
  todosLosCombos = computed(() => {
    return this.productosRaw().filter(p => p.nombre.toLowerCase().startsWith('combo'));
  });

  /**
   * ¿Qué hace?: Separa los productos cuyo nombre no comienza con 'combo' para listar artículos individuales.
   * ¿Qué necesita y qué devuelve?: Recibe: el signal productosRaw(). Devuelve: un arreglo con los productos individuales del Candy Bar.
   * ¿Para qué nos sirve?: Presentar bebidas, pochoclos y snacks sueltos diferenciados de los combos promocionales.
   */
  todosLosProductosIndividuales = computed(() => {
    return this.productosRaw().filter(p => !p.nombre.toLowerCase().startsWith('combo'));
  });

  // Lista general filtrada
  /**
   * ¿Qué hace?: Filtra productosRaw combinando el texto de búsqueda por nombre y la categoría seleccionada.
   * ¿Qué necesita y qué devuelve?: Recibe: productosRaw(), filtroBusqueda() y filtroCategoria(). Devuelve: arreglo filtrado de productos.
   * ¿Para qué nos sirve?: Actualizar en tiempo real el listado de productos visibles según los criterios elegidos por el cliente.
   */
  productosFiltrados = computed(() => {
    let filtrados = this.productosRaw();

    const busqueda = this.filtroBusqueda().toLowerCase();
    if (busqueda) {
      filtrados = filtrados.filter(p => p.nombre.toLowerCase().includes(busqueda));
    }

    const cat = this.filtroCategoria();
    if (cat !== 'todos') {
      if (cat === 'combo') {
        filtrados = filtrados.filter(p => p.nombre.toLowerCase().startsWith('combo'));
      } else {
        filtrados = filtrados.filter(p => p.categoria === cat);
      }
    }

    return filtrados;
  });

  /**
   * ¿Qué hace?: Establece el valor del filtro de categoría activo para el catálogo de Candy Bar.
   * ¿Qué necesita y qué devuelve?: Recibe: cat (string con la categoría o 'todos'/'combo'). Devuelve: void (actualiza filtroCategoria).
   * ¿Para qué nos sirve?: Responder a la selección de categorías por parte del usuario en los controles de filtro.
   */
  seleccionarFiltro(cat: string) {
    this.filtroCategoria.set(cat);
  }

  /**
   * ¿Qué hace?: Lee el texto ingresado en el input de búsqueda y actualiza el signal filtroBusqueda.
   * ¿Qué necesita y qué devuelve?: Recibe: event (Event del elemento HTMLInputElement). Devuelve: void (actualiza filtroBusqueda).
   * ¿Para qué nos sirve?: Filtrar dinámicamente los productos del Candy Bar mientras el usuario escribe en el buscador.
   */
  buscar(event: Event) {
    const el = event.target as HTMLInputElement;
    this.filtroBusqueda.set(el.value);
  }

  /**
   * ¿Qué hace?: Comprueba que exista al menos una entrada de cine en el carrito y agrega una unidad del producto elegido.
   * ¿Qué necesita y qué devuelve?: Recibe: producto (objeto del catálogo) y lee cart.tickets(). Devuelve: void (muestra alerta o llama a cart.addCandy).
   * ¿Para qué nos sirve?: Aplicar la regla de negocio de no vender Candy Bar sin entradas previas y sumar el ítem al carrito.
   */
  agregar(producto: any) {
    if (this.cart.tickets().length === 0) {
      alert('🎟️ ¡Ey! Primero tenés que elegir al menos una entrada de cine antes de pasar por el Candy Bar.');
      return;
    }
    this.cart.addCandy(producto, 1);
  }
}

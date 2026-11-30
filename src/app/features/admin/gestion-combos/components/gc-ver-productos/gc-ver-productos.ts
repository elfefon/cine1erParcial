import { Component, inject, signal, computed } from '@angular/core';
import { CombosStateService } from '../../services/combos-state.service';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { SupabaseService } from '../../../../../core/services/supabase.service';

/**
 * ¿Qué hace?: Lista los productos individuales del candy store con filtro en tiempo real y acciones de edición modal o eliminación.
 * ¿Qué necesita y qué devuelve?: Inyecta CombosStateService, FormBuilder y SupabaseService; administra filtro, productoEditando y productoEditForm.
 * ¿Para qué nos sirve?: Proveer el CRUD administrativo de consulta, actualización y baja de productos sueltos en la tabla HTML.
 */
@Component({
  selector: 'app-gc-ver-productos',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './gc-ver-productos.html'
})
export class GcVerProductosComponent {
  state = inject(CombosStateService);
  private fb = inject(FormBuilder);
  private supabase = inject(SupabaseService);

  filtro = signal('');
  
  /**
   * ¿Qué hace?: Filtra reactivamente los productos individuales por coincidencia parcial en el nombre o en la categoría.
   * ¿Qué necesita y qué devuelve?: Lee los signals filtro y state.productos; devuelve un arreglo filtrado de productos.
   * ¿Para qué nos sirve?: Mostrar en la tabla HTML únicamente los productos que coinciden con el criterio escrito en el buscador.
   */
  filtrados = computed(() => {
    const s = this.filtro().toLowerCase();
    if (!s) return this.state.productos();
    return this.state.productos().filter(p => p.nombre.toLowerCase().includes(s) || p.categoria?.toLowerCase().includes(s));
  });

  /**
   * ¿Qué hace?: Actualiza el signal de búsqueda con el texto ingresado por el administrador en el filtro de productos.
   * ¿Qué necesita y qué devuelve?: Recibe e (Event del input HTML); no devuelve valor y asigna el nuevo texto al signal filtro.
   * ¿Para qué nos sirve?: Recalcular automáticamente el listado filtrados mostrado en la tabla de productos disponibles.
   */
  onBuscar(e: Event) { this.filtro.set((e.target as HTMLInputElement).value); }

  productoEditando = signal<any | null>(null);
  productoEditForm = this.fb.nonNullable.group({
    id: [''], nombre: ['', Validators.required], categoria: ['Comida', Validators.required],
    precio: [0, [Validators.required, Validators.min(0)]], imagen_url: ['']
  });

  /**
   * ¿Qué hace?: Abre el modal de edición de producto y precarga el formulario con los datos actuales del ítem elegido.
   * ¿Qué necesita y qué devuelve?: Recibe p (objeto producto); no devuelve valor y actualiza productoEditando y productoEditForm.
   * ¿Para qué nos sirve?: Permitir al administrador editar nombre, categoría, precio o imagen del producto sin reescribir todos los campos.
   */
  abrirModificar(p: any) {
    this.productoEditando.set(p);
    this.productoEditForm.patchValue({ id: p.id, nombre: p.nombre, categoria: p.categoria || 'Comida', precio: p.precio, imagen_url: p.imagen_url || '' });
  }

  /**
   * ¿Qué hace?: Cierra el modal de edición de producto limpiando la referencia al elemento actualmente seleccionado.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; no devuelve valor y asigna null al signal productoEditando.
   * ¿Para qué nos sirve?: Descartar la edición abierta desde el botón de cierre o ocultar el modal tras guardar los cambios.
   */
  cerrarModificar() { this.productoEditando.set(null); }

  /**
   * ¿Qué hace?: Valida productoEditForm, actualiza el producto en Supabase, cierra el modal, recarga el catálogo y audita la acción.
   * ¿Qué necesita y qué devuelve?: Lee productoEditForm; devuelve Promise<void> tras actualizar nombre, categoría, precio, costo_puntos e imagen_url.
   * ¿Para qué nos sirve?: Persistir modificaciones de productos individuales en 'candy_products' recalculando puntos y registrando 'UPDATE_CANDY_PRODUCT'.
   */
  async guardarModificacion() {
    if (this.productoEditForm.valid) {
      const data = this.productoEditForm.getRawValue();
      await this.supabase.client.from('candy_products').update({
        nombre: data.nombre, categoria: data.categoria, precio: data.precio,
        costo_puntos: Math.floor(data.precio / 5), imagen_url: data.imagen_url
      }).eq('id', data.id);
      this.cerrarModificar();
      await this.state.cargarCombos();
      await this.state.registrarAccion('UPDATE_CANDY_PRODUCT');
    }
  }
  /**
   * ¿Qué hace?: Pide confirmación al usuario y borra permanentemente un producto individual de 'candy_products' en Supabase.
   * ¿Qué necesita y qué devuelve?: Recibe id (string identificador del producto); devuelve Promise<void> tras borrar, recargar estado y registrar acción.
   * ¿Para qué nos sirve?: Dar de baja productos que ya no se comercializan, alertando en caso de error y registrando 'DELETE_CANDY_PRODUCT'.
   */
  async eliminar(id: string) {
    if (confirm("¿Estás seguro de que deseas eliminar este producto permanentemente?")) {
      const { error } = await this.supabase.client.from('candy_products').delete().eq('id', id);
      if (error) {
        alert("Error al eliminar el producto: " + error.message);
      } else {
        await this.state.cargarCombos();
        await this.state.registrarAccion('DELETE_CANDY_PRODUCT');
      }
    }
  }
}

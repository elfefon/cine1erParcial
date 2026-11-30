import { Component, inject, signal, computed } from '@angular/core';
import { CombosStateService } from '../../services/combos-state.service';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { SupabaseService } from '../../../../../core/services/supabase.service';

/**
 * ¿Qué hace?: Muestra el listado de combos armados con búsqueda en vivo y permite editarlos en un modal o eliminarlos.
 * ¿Qué necesita y qué devuelve?: Inyecta CombosStateService, FormBuilder y SupabaseService; administra signals de filtro, edición y productosEdit.
 * ¿Para qué nos sirve?: Centralizar la consulta, modificación de precios/productos y eliminación de combos existentes en el candy store.
 */
@Component({
  selector: 'app-gc-ver-combos',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './gc-ver-combos.html'
})
export class GcVerCombosComponent {
  state = inject(CombosStateService);
  private fb = inject(FormBuilder);
  private supabase = inject(SupabaseService);

  filtro = signal('');
  
  /**
   * ¿Qué hace?: Filtra reactivamente los combos del estado global según el texto ingresado en el buscador principal.
   * ¿Qué necesita y qué devuelve?: Lee los signals filtro y state.combos; devuelve el arreglo de combos cuyo nombre coincide con la búsqueda.
   * ¿Para qué nos sirve?: Renderizar únicamente los combos relevantes en la tabla HTML mientras el usuario escribe en la barra de búsqueda.
   */
  filtrados = computed(() => {
    const s = this.filtro().toLowerCase();
    if (!s) return this.state.combos();
    return this.state.combos().filter(c => c.nombre.toLowerCase().includes(s));
  });

  /**
   * ¿Qué hace?: Captura el valor del campo de búsqueda de combos y lo asigna al signal filtro.
   * ¿Qué necesita y qué devuelve?: Recibe e (Event del input de texto); no devuelve valor y actualiza el estado del filtro.
   * ¿Para qué nos sirve?: Activar el filtrado instantáneo de la tabla de combos armados en la vista.
   */
  onBuscar(e: Event) { this.filtro.set((e.target as HTMLInputElement).value); }

  comboEditando = signal<any | null>(null);
  comboEditForm = this.fb.nonNullable.group({
    id: [''], nombre: ['', Validators.required], precio: [0, [Validators.required, Validators.min(0)]]
  });

  productosEdit = signal<any[]>([]);
  filtroProd = signal('');

  /**
   * ¿Qué hace?: Obtiene los productos individuales disponibles dentro del modal de edición filtrados por el buscador interno.
   * ¿Qué necesita y qué devuelve?: Lee filtroProd y state.productos; devuelve un arreglo reactivo con los productos que coinciden por nombre.
   * ¿Para qué nos sirve?: Permitir buscar y sumar nuevos productos al combo mientras se lo está editando en el modal.
   */
  disponibles = computed(() => {
    const s = this.filtroProd().toLowerCase();
    if (!s) return this.state.productos();
    return this.state.productos().filter(p => p.nombre.toLowerCase().includes(s));
  });

  /**
   * ¿Qué hace?: Actualiza el filtro de búsqueda de productos dentro del modal de modificación de combos.
   * ¿Qué necesita y qué devuelve?: Recibe e (Event del input del modal); no devuelve valor y modifica el signal filtroProd.
   * ¿Para qué nos sirve?: Acotar en tiempo real la lista de productos disponibles para añadir durante la edición de un combo.
   */
  onBuscarProd(e: Event) { this.filtroProd.set((e.target as HTMLInputElement).value); }

  /**
   * ¿Qué hace?: Agrega un producto individual a la lista temporal de contenido del combo en edición.
   * ¿Qué necesita y qué devuelve?: Recibe p (objeto producto); no devuelve valor y añade el ítem al signal productosEdit.
   * ¿Para qué nos sirve?: Permitir incorporar productos adicionales al combo abierto en el modal antes de guardar los cambios.
   */
  agregar(p: any) { this.productosEdit.update(l => [...l, p]); }

  /**
   * ¿Qué hace?: Quita un producto de la lista temporal del combo en edición utilizando su índice en el arreglo.
   * ¿Qué necesita y qué devuelve?: Recibe index (posición numérica a remover); no devuelve valor y actualiza el signal productosEdit.
   * ¿Para qué nos sirve?: Dar soporte para retirar productos de un combo desde el modal de modificación sin afectar los datos hasta confirmar.
   */
  quitar(index: number) { this.productosEdit.update(l => { const n = [...l]; n.splice(index, 1); return n; }); }

  /**
   * ¿Qué hace?: Abre el modal de edición cargando el combo seleccionado, sus productos incluidos y los valores de comboEditForm.
   * ¿Qué necesita y qué devuelve?: Recibe c (objeto combo seleccionado); no devuelve valor y rellena comboEditando, productosEdit y comboEditForm.
   * ¿Para qué nos sirve?: Precargar todos los datos actuales del combo en el formulario modal para facilitar su modificación.
   */
  abrirModificar(c: any) {
    this.comboEditando.set(c);
    this.productosEdit.set(c.productos_incluidos || []);
    this.comboEditForm.patchValue({ id: c.id, nombre: c.nombre, precio: c.precio });
  }

  /**
   * ¿Qué hace?: Cierra el modal de edición limpiando la referencia al combo que se estaba modificando.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; no devuelve valor y establece comboEditando en null.
   * ¿Para qué nos sirve?: Ocultar el diálogo modal al cancelar la edición o inmediatamente después de guardar una modificación.
   */
  cerrarModificar() { this.comboEditando.set(null); }

  /**
   * ¿Qué hace?: Valida los datos editados del combo, actualiza el registro en Supabase, cierra el modal y refresca el estado.
   * ¿Qué necesita y qué devuelve?: Lee comboEditForm y productosEdit; devuelve Promise<void> tras actualizar 'candy_products' y alertar si no hay productos.
   * ¿Para qué nos sirve?: Persistir cambios de nombre, precio, costo en puntos y productos incluidos, registrando la acción 'UPDATE_COMBO'.
   */
  async guardarModificacion() {
    if (this.comboEditForm.valid && this.productosEdit().length > 0) {
      const data = this.comboEditForm.getRawValue();
      await this.supabase.client.from('candy_products').update({
        nombre: data.nombre, precio: data.precio,
        costo_puntos: Math.floor(data.precio / 5), productos_incluidos: this.productosEdit()
      }).eq('id', data.id);
      this.cerrarModificar();
      await this.state.cargarCombos();
      await this.state.registrarAccion('UPDATE_COMBO');
    } else if (this.productosEdit().length === 0) {
      alert('Debes agregar al menos un producto al combo.');
    }
  }
  /**
   * ¿Qué hace?: Solicita confirmación y elimina de forma permanente un combo de la tabla 'candy_products' en Supabase.
   * ¿Qué necesita y qué devuelve?: Recibe id (string | undefined del combo); devuelve Promise<void> y recarga el estado si no hubo errores.
   * ¿Para qué nos sirve?: Permitir dar de baja combos obsoletos, notificando errores si falla y registrando 'DELETE_COMBO' al completarse.
   */
  async eliminar(id: string | undefined) {
    if (!id) return;
    if (confirm("¿Estás seguro de que deseas eliminar este combo permanentemente?")) {
      const { error } = await this.supabase.client.from('candy_products').delete().eq('id', id);
      if (error) {
        alert("Error al eliminar el combo: " + error.message);
      } else {
        await this.state.cargarCombos();
        await this.state.registrarAccion('DELETE_COMBO');
      }
    }
  }
}

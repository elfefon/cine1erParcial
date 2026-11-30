import { Component, inject, signal, computed } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SupabaseService } from '../../../../../core/services/supabase.service';
import { CombosStateService } from '../../services/combos-state.service';
import { Router } from '@angular/router';

/**
 * ¿Qué hace?: Permite armar y registrar un nuevo combo seleccionando productos individuales y aplicando un porcentaje de descuento.
 * ¿Qué necesita y qué devuelve?: Inyecta FormBuilder, SupabaseService, CombosStateService y Router; gestiona comboForm y signals de selección y precios.
 * ¿Para qué nos sirve?: Facilitar la creación de combos en 'candy_products' con cálculo automático de precio final y costo en puntos.
 */
@Component({
  selector: 'app-gc-crear-combo',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './gc-crear-combo.html'
})
export class GcCrearComboComponent {
  private fb = inject(FormBuilder);
  private supabase = inject(SupabaseService);
  state = inject(CombosStateService);
  private router = inject(Router);

  comboForm = this.fb.nonNullable.group({
    nombre: ['', Validators.required],
    descuento_porcentaje: [10, [Validators.required, Validators.min(0), Validators.max(100)]]
  });

  productosSeleccionados = signal<any[]>([]);
  filtro = signal('');

  /**
   * ¿Qué hace?: Calcula la lista de productos individuales disponibles filtrados por el texto de búsqueda ingresado.
   * ¿Qué necesita y qué devuelve?: Lee los signals filtro y state.productos; devuelve un arreglo reactivo con los productos coincidentes por nombre.
   * ¿Para qué nos sirve?: Actualizar en tiempo real el panel izquierdo de búsqueda de productos en la plantilla HTML al armar un combo.
   */
  disponibles = computed(() => {
    const s = this.filtro().toLowerCase();
    if (!s) return this.state.productos();
    return this.state.productos().filter(p => p.nombre.toLowerCase().includes(s));
  });

  /**
   * ¿Qué hace?: Actualiza el signal de filtro con el texto escrito en el campo de búsqueda de productos.
   * ¿Qué necesita y qué devuelve?: Recibe e (Event del input HTML); no devuelve valor y modifica el signal filtro.
   * ¿Para qué nos sirve?: Disparar el recalculo del listado disponibles para encontrar rápido los productos a sumar al combo.
   */
  onBuscar(e: Event) { this.filtro.set((e.target as HTMLInputElement).value); }

  /**
   * ¿Qué hace?: Añade un producto individual al listado temporal de ítems que conformarán el nuevo combo.
   * ¿Qué necesita y qué devuelve?: Recibe p (objeto producto); no devuelve valor y agrega el elemento al signal productosSeleccionados.
   * ¿Para qué nos sirve?: Permitir incorporar uno o más productos (incluso repetidos) desde la lista de disponibles hacia el contenido del combo.
   */
  agregar(p: any) { this.productosSeleccionados.update(l => [...l, p]); }
  /**
   * ¿Qué hace?: Remueve un producto del listado temporal del combo según su posición en el arreglo.
   * ¿Qué necesita y qué devuelve?: Recibe index (posición numérica del ítem); no devuelve valor y actualiza productosSeleccionados.
   * ¿Para qué nos sirve?: Posibilitar que el administrador corrija o descarte productos ya añadidos antes de guardar el combo.
   */
  quitar(index: number) { this.productosSeleccionados.update(l => { const n = [...l]; n.splice(index, 1); return n; }); }

  /**
   * ¿Qué hace?: Suma el precio individual de todos los productos actualmente seleccionados para el combo.
   * ¿Qué necesita y qué devuelve?: Lee el signal productosSeleccionados; devuelve un number con la suma total sin descuentos.
   * ¿Para qué nos sirve?: Mostrar el valor acumulado de referencia antes de aplicar el porcentaje de descuento del combo.
   */
  precioPartes = computed(() => {
    return this.productosSeleccionados().reduce((sum, p) => sum + (p.precio || 0), 0);
  });

  /**
   * ¿Qué hace?: Calcula el precio definitivo del combo aplicando el porcentaje de descuento ingresado al total de las partes.
   * ¿Qué necesita y qué devuelve?: Lee precioPartes y el control descuento_porcentaje de comboForm; devuelve un entero redondeado hacia abajo (Math.floor).
   * ¿Para qué nos sirve?: Mostrar en vivo el precio de venta resultante y utilizarlo al persistir el combo en Supabase.
   */
  precioFinal = computed(() => {
    const total = this.precioPartes();
    const descuento = this.comboForm.get('descuento_porcentaje')?.value || 0;
    return Math.floor(total * (1 - descuento / 100));
  });

  /**
   * ¿Qué hace?: Valida el formulario y la selección de productos, guarda el combo en Supabase, recarga el estado y redirige al menú.
   * ¿Qué necesita y qué devuelve?: Lee comboForm, precioFinal y productosSeleccionados; devuelve Promise<void> e inserta en 'candy_products' si todo es válido.
   * ¿Para qué nos sirve?: Completar el alta del combo con su costo en puntos (1/5 del precio) y registrar la acción 'CREATE_COMBO' en auditoría.
   */
  async onSubmit() {
    if (this.comboForm.valid && this.productosSeleccionados().length > 0) {
      const f = this.comboForm.getRawValue();
      const precioCalculado = this.precioFinal();
      const combo = {
        nombre: f.nombre, categoria: 'Combo', precio: precioCalculado,
        costo_puntos: Math.floor(precioCalculado / 5), imagen_url: null, productos_incluidos: this.productosSeleccionados()
      };
      await this.supabase.insertData('candy_products', combo);
      await this.state.cargarCombos();
      await this.state.registrarAccion('CREATE_COMBO');
      this.router.navigate(['/admin/combos/menu']);
    } else if (this.productosSeleccionados().length === 0) {
      alert('Debes agregar al menos un producto al combo.');
    }
  }
}

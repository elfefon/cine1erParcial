import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SupabaseService } from '../../../../../core/services/supabase.service';
import { CombosStateService } from '../../services/combos-state.service';
import { Router } from '@angular/router';

/**
 * ¿Qué hace?: Gestiona el formulario de creación de productos individuales (comida, bebida o golosina) para el candy store.
 * ¿Qué necesita y qué devuelve?: Inyecta FormBuilder, SupabaseService, CombosStateService y Router; expone el FormGroup reactivo productoForm.
 * ¿Para qué nos sirve?: Permitir al administrador dar de alta nuevos productos sueltos que luego pueden venderse o incluirse en combos.
 */
@Component({
  selector: 'app-gc-crear-producto',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './gc-crear-producto.html'
})
export class GcCrearProductoComponent {
  private fb = inject(FormBuilder);
  private supabase = inject(SupabaseService);
  private state = inject(CombosStateService);
  private router = inject(Router);

  productoForm = this.fb.nonNullable.group({
    nombre: ['', Validators.required],
    categoria: ['Comida', Validators.required],
    precio: [0, [Validators.required, Validators.min(0)]],
    imagen_url: ['']
  });

  /**
   * ¿Qué hace?: Valida productoForm, inserta el nuevo producto en 'candy_products', refresca el estado global y vuelve al menú.
   * ¿Qué necesita y qué devuelve?: Lee los valores crudos de productoForm; devuelve Promise<void> tras persistir, recargar y loguear la acción.
   * ¿Para qué nos sirve?: Guardar el producto en Supabase calculando automáticamente su costo en puntos (1/5 del precio) y registrando 'CREATE_CANDY_PRODUCT'.
   */
  async onSubmit() {
    if (this.productoForm.valid) {
      const f = this.productoForm.getRawValue();
      const producto = {
        nombre: f.nombre,
        categoria: f.categoria,
        precio: f.precio,
        costo_puntos: Math.floor(f.precio / 5),
        imagen_url: f.imagen_url,
        productos_incluidos: null
      };
      await this.supabase.insertData('candy_products', producto);
      await this.state.cargarCombos();
      await this.state.registrarAccion('CREATE_CANDY_PRODUCT');
      this.router.navigate(['/admin/combos/menu']);
    }
  }
}

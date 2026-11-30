import { Injectable, inject, signal, computed } from '@angular/core';
import { SupabaseService } from '../../../../core/services/supabase.service';
import { Combo } from '../../../../models/combo.interface';

/**
 * ¿Qué hace?: Servicio centralizado de estado reactivo para los combos armados y productos individuales del candy store.
 * ¿Qué necesita y qué devuelve?: Inyecta SupabaseService; expone los signals combos y productos junto con métodos de recarga y auditoría.
 * ¿Para qué nos sirve?: Compartir en memoria la lista sincronizada de productos y combos entre todas las pantallas administrativas sin repetir consultas.
 */
@Injectable({
  providedIn: 'root'
})
export class CombosStateService {
  private supabase = inject(SupabaseService);

  combos = signal<Combo[]>([]);
  productos = signal<any[]>([]);

  /**
   * ¿Qué hace?: Inicializa el servicio disparando la carga inicial de combos y productos desde la base de datos.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; no devuelve valor y ejecuta cargarCombos() al instanciarse el servicio.
   * ¿Para qué nos sirve?: Garantizar que los signals combos y productos cuenten con datos disponibles apenas el usuario ingresa al módulo.
   */
  constructor() {
    this.cargarCombos();
  }

  /**
   * ¿Qué hace?: Consulta la tabla 'candy_products' en Supabase y separa los registros en combos y productos individuales.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; devuelve Promise<void> y actualiza los signals combos y productos (o los vacía si no hay datos).
   * ¿Para qué nos sirve?: Mantener sincronizado el catálogo local de administración luego de cargar la página o realizar altas, bajas o ediciones.
   */
  async cargarCombos() {
    const data = await this.supabase.getTableData<any>('candy_products');
    if (data) {
      this.combos.set(data.filter((item: any) => item.categoria === 'Combo'));
      this.productos.set(data.filter((item: any) => item.categoria !== 'Combo'));
    } else {
      this.combos.set([]);
      this.productos.set([]);
    }
  }

  /**
   * ¿Qué hace?: Registra en la tabla 'activity_logs' una acción administrativa realizada sobre el módulo Candy por el usuario autenticado.
   * ¿Qué necesita y qué devuelve?: Recibe tipo (string identificador de la acción); devuelve Promise<void> tras insertar el registro si hay sesión activa.
   * ¿Para qué nos sirve?: Dejar trazabilidad de auditoría sobre creaciones, modificaciones y eliminaciones de combos o productos.
   */
  async registrarAccion(tipo: string) {
    const user = await this.supabase.auth.getUser();
    if (user.data.user) {
      await this.supabase.insertData('activity_logs', {
        accion: tipo,
        entidad_afectada: 'Candy',
        user_id: user.data.user.id
      });
    }
  }
}

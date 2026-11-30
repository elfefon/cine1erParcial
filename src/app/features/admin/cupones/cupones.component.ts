import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SupabaseService } from '../../../core/services/supabase.service';

export interface Coupon {
  id: string;
  codigo: string;
  porcentaje_descuento: number;
  es_primera_compra: boolean;
  edad_minima: number;
  activo: boolean;
  fecha_expiracion: string | null;
}

/**
 * ¿Qué hace?: Componente CRUD para administrar los cupones de descuento del cine, sus reglas y estado de vigencia.
 * ¿Qué necesita y qué devuelve?: Inyecta SupabaseService y FormBuilder; mantiene señales de listado, carga y modal junto a cuponForm.
 * ¿Para qué nos sirve?: Permitir crear, editar, activar/desactivar y eliminar códigos promocionales aplicables en la compra de entradas.
 */
@Component({
  selector: 'app-cupones',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './cupones.component.html',
  styleUrl: './cupones.component.css'
})
export class CuponesComponent implements OnInit {
  private supabase = inject(SupabaseService);
  private fb = inject(FormBuilder);

  cupones = signal<Coupon[]>([]);
  loading = signal(true);
  
  // Modal states
  showModal = signal(false);
  isEditing = signal(false);
  currentId = signal<string | null>(null);

  cuponForm = this.fb.nonNullable.group({
    codigo: ['', [Validators.required, Validators.maxLength(30)]],
    porcentaje_descuento: [10, [Validators.required, Validators.min(1), Validators.max(100)]],
    es_primera_compra: [false],
    edad_minima: [0, [Validators.min(0)]],
    activo: [true],
    fecha_expiracion: ['']
  });

  /**
   * ¿Qué hace?: Carga el listado inicial de cupones al montar el componente.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; ejecuta cargarCupones de forma asíncrona y devuelve Promise<void>.
   * ¿Para qué nos sirve?: Mostrar los cupones registrados apenas el administrador abre la sección de promociones.
   */
  async ngOnInit() {
    await this.cargarCupones();
  }

  /**
   * ¿Qué hace?: Consulta todos los cupones en la tabla coupons ordenados alfabéticamente por código.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; actualiza las señales loading y cupones según la respuesta de Supabase (Promise<void>).
   * ¿Para qué nos sirve?: Mantener sincronizada la tabla de cupones después de cargar la vista o realizar altas, bajas y cambios.
   */
  async cargarCupones() {
    this.loading.set(true);
    const { data, error } = await this.supabase.client
      .from('coupons')
      .select('*')
      .order('codigo');
      
    if (data) {
      this.cupones.set(data);
    } else {
      console.error('Error fetching coupons', error);
    }
    this.loading.set(false);
  }

  /**
   * ¿Qué hace?: Prepara el formulario con valores por defecto y abre el modal en modo de creación de cupón.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; reinicia isEditing, currentId y cuponForm, y activa showModal sin devolver valor.
   * ¿Para qué nos sirve?: Habilitar el alta limpia de un nuevo cupón sin arrastrar datos de ediciones anteriores.
   */
  abrirCrear() {
    this.isEditing.set(false);
    this.currentId.set(null);
    this.cuponForm.reset({
      codigo: '',
      porcentaje_descuento: 10,
      es_primera_compra: false,
      edad_minima: 0,
      activo: true,
      fecha_expiracion: ''
    });
    this.showModal.set(true);
  }

  /**
   * ¿Qué hace?: Carga los datos de un cupón existente en el formulario, formatea su expiración local y abre el modal en modo edición.
   * ¿Qué necesita y qué devuelve?: Recibe cupon de tipo Coupon; actualiza isEditing, currentId, cuponForm y showModal sin devolver valor.
   * ¿Para qué nos sirve?: Permitir modificar reglas, porcentaje o fecha de vencimiento de un cupón ya guardado.
   */
  abrirEditar(cupon: Coupon) {
    this.isEditing.set(true);
    this.currentId.set(cupon.id);
    
    // Formatear fecha para el input datetime-local si existe
    let fExp = '';
    if (cupon.fecha_expiracion) {
      const d = new Date(cupon.fecha_expiracion);
      // Ajuste simple para datetime-local (YYYY-MM-DDThh:mm)
      d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
      fExp = d.toISOString().slice(0, 16);
    }

    this.cuponForm.patchValue({
      codigo: cupon.codigo,
      porcentaje_descuento: cupon.porcentaje_descuento,
      es_primera_compra: cupon.es_primera_compra,
      edad_minima: cupon.edad_minima,
      activo: cupon.activo,
      fecha_expiracion: fExp
    });
    this.showModal.set(true);
  }

  /**
   * ¿Qué hace?: Oculta el modal de creación o edición de cupones.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; establece la señal showModal en false sin devolver valor.
   * ¿Para qué nos sirve?: Cerrar la ventana emergente cuando el usuario cancela o finaliza una operación.
   */
  cerrarModal() {
    this.showModal.set(false);
  }

  /**
   * ¿Qué hace?: Valida el formulario y rango de descuento, normaliza el código a mayúsculas y crea o actualiza el cupón en Supabase.
   * ¿Qué necesita y qué devuelve?: Lee cuponForm, isEditing y currentId; persiste en coupons, cierra el modal y recarga el listado (Promise<void>).
   * ¿Para qué nos sirve?: Guardar altas y modificaciones de cupones evitando descuentos inválidos o códigos duplicados.
   */
  async guardar() {
    if (this.cuponForm.invalid) {
      this.cuponForm.markAllAsTouched();
      return;
    }

    const val = this.cuponForm.getRawValue();
    
    // Validar descuento
    if (val.porcentaje_descuento < 1 || val.porcentaje_descuento > 100) {
      alert("El descuento debe ser entre 1 y 100%");
      return;
    }

    const payload = {
      codigo: val.codigo.toUpperCase().trim(),
      porcentaje_descuento: val.porcentaje_descuento,
      es_primera_compra: val.es_primera_compra,
      edad_minima: val.edad_minima,
      activo: val.activo,
      fecha_expiracion: val.fecha_expiracion ? new Date(val.fecha_expiracion).toISOString() : null
    };

    if (this.isEditing() && this.currentId()) {
      const { error } = await this.supabase.client.from('coupons').update(payload).eq('id', this.currentId());
      if (error) {
        alert("Error al actualizar (quizás el código ya existe).");
        return;
      }
    } else {
      const { error } = await this.supabase.client.from('coupons').insert(payload);
      if (error) {
        alert("Error al crear (quizás el código ya existe).");
        return;
      }
    }

    this.cerrarModal();
    await this.cargarCupones();
  }

  /**
   * ¿Qué hace?: Solicita confirmación al administrador y elimina permanentemente el cupón actualmente seleccionado en Supabase.
   * ¿Qué necesita y qué devuelve?: Lee currentId(); si se confirma, borra el registro en coupons, cierra el modal y recarga cupones (Promise<void>).
   * ¿Para qué nos sirve?: Retirar cupones obsoletos o creados por error desde el formulario de edición.
   */
  async eliminar() {
    if (!this.currentId()) return;
    
    if (confirm("¿Estás seguro de que deseas eliminar este cupón permanentemente?")) {
      const { error } = await this.supabase.client.from('coupons').delete().eq('id', this.currentId());
      if (error) {
        alert("Error al eliminar el cupón.");
      } else {
        this.cerrarModal();
        await this.cargarCupones();
      }
    }
  }
}

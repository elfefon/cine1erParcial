import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SupabaseService } from '../../../core/services/supabase.service';
import { ToastService } from '../../../core/services/toast';

export interface Sala {
  id: string;
  nombre: string;
  filas: number;
  columnas: number;
  estado: string; // 'activa', 'mantenimiento'
}

/**
 * ¿Qué hace?: Componente CRUD para administrar las salas del cine, sus dimensiones de filas y columnas y su estado operativo.
 * ¿Qué necesita y qué devuelve?: Inyecta SupabaseService, FormBuilder y ToastService; gestiona señales de salas, carga y modal con salaForm.
 * ¿Para qué nos sirve?: Configurar y mantener disponibles las salas y su capacidad de butacas para la programación de funciones.
 */
@Component({
  selector: 'app-salas',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './salas.html',
  styleUrl: './salas.css'
})
export class SalasComponent implements OnInit {
  private supabase = inject(SupabaseService);
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);

  salas = signal<Sala[]>([]);
  loading = signal(true);
  
  showModal = signal(false);
  isEditing = signal(false);
  currentId = signal<string | null>(null);

  salaForm = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.maxLength(50)]],
    filas: [10, [Validators.required, Validators.min(1), Validators.max(26)]],
    columnas: [10, [Validators.required, Validators.min(1), Validators.max(100)]],
    estado: ['activa', Validators.required]
  });

  /**
   * ¿Qué hace?: Inicia la carga del listado de salas al montar el componente.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; invoca cargarSalas de forma asíncrona y devuelve Promise<void>.
   * ¿Para qué nos sirve?: Mostrar las salas configuradas y su estado apenas el administrador ingresa a la sección.
   */
  async ngOnInit() {
    await this.cargarSalas();
  }

  /**
   * ¿Qué hace?: Consulta todas las salas en la tabla rooms de Supabase ordenadas por nombre.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; actualiza loading y guarda los registros recibidos en la señal salas (Promise<void>).
   * ¿Para qué nos sirve?: Refrescar el listado de salas al iniciar o tras crear, editar o eliminar una sala.
   */
  async cargarSalas() {
    this.loading.set(true);
    const { data, error } = await this.supabase.client
      .from('rooms')
      .select('*')
      .order('nombre');
      
    if (data) {
      this.salas.set(data);
    }
    this.loading.set(false);
  }

  /**
   * ¿Qué hace?: Restablece el formulario con dimensiones base de 10x10 y estado activo, y abre el modal para crear una sala.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; limpia isEditing y currentId, reinicia salaForm y activa showModal sin devolver valor.
   * ¿Para qué nos sirve?: Permitir dar de alta una nueva sala desde un formulario limpio y con valores iniciales válidos.
   */
  abrirCrear() {
    this.isEditing.set(false);
    this.currentId.set(null);
    this.salaForm.reset({
      nombre: '',
      filas: 10,
      columnas: 10,
      estado: 'activa'
    });
    this.showModal.set(true);
  }

  /**
   * ¿Qué hace?: Carga en el formulario los atributos de una sala existente y abre el modal en modo edición.
   * ¿Qué necesita y qué devuelve?: Recibe sala de tipo Sala; actualiza isEditing, currentId, salaForm y showModal sin devolver valor.
   * ¿Para qué nos sirve?: Modificar el nombre, cantidad de filas/columnas o estado de mantenimiento de una sala registrada.
   */
  abrirEditar(sala: Sala) {
    this.isEditing.set(true);
    this.currentId.set(sala.id);
    this.salaForm.patchValue({
      nombre: sala.nombre,
      filas: sala.filas,
      columnas: sala.columnas,
      estado: sala.estado
    });
    this.showModal.set(true);
  }

  /**
   * ¿Qué hace?: Cierra el modal de creación o edición de sala.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; establece showModal en false sin devolver valor.
   * ¿Para qué nos sirve?: Ocultar el cuadro de diálogo cuando el usuario cancela o concluye una operación sobre salas.
   */
  cerrarModal() {
    this.showModal.set(false);
  }

  /**
   * ¿Qué hace?: Valida el formulario y la unicidad del nombre, y crea o actualiza la sala en Supabase mostrando notificaciones.
   * ¿Qué necesita y qué devuelve?: Lee salaForm, salas(), isEditing() y currentId(); persiste en rooms, cierra modal y recarga salas (Promise<void>).
   * ¿Para qué nos sirve?: Evitar nombres de sala duplicados y guardar cambios estructurales o de disponibilidad de forma segura.
   */
  async guardar() {
    if (this.salaForm.invalid) {
      this.salaForm.markAllAsTouched();
      return;
    }

    const val = this.salaForm.getRawValue();
    
    // Check para nombre duplicado
    const nombreNormalizado = val.nombre.trim().toLowerCase();
    const duplicado = this.salas().find(s => 
      s.nombre.toLowerCase() === nombreNormalizado && 
      (!this.isEditing() || s.id !== this.currentId())
    );

    if (duplicado) {
      this.toast.error("Ya existe una sala con ese nombre.");
      return;
    }

    const payload = {
      nombre: val.nombre.trim(),
      filas: val.filas,
      columnas: val.columnas,
      estado: val.estado
    };

    if (this.isEditing() && this.currentId()) {
      const { error } = await this.supabase.client.from('rooms').update(payload).eq('id', this.currentId());
      if (error) {
        this.toast.error("Error al actualizar la sala.");
        console.error(error);
        return;
      } else {
        this.toast.success("Sala actualizada exitosamente.");
      }
    } else {
      const { error } = await this.supabase.client.from('rooms').insert(payload);
      if (error) {
        this.toast.error("Error al crear la sala.");
        console.error(error);
        return;
      } else {
        this.toast.success("Sala creada exitosamente.");
      }
    }

    this.cerrarModal();
    await this.cargarSalas();
  }

  /**
   * ¿Qué hace?: Solicita confirmación y elimina de Supabase la sala seleccionada junto con sus butacas asociadas.
   * ¿Qué necesita y qué devuelve?: Lee currentId(); si el usuario confirma, borra en rooms, notifica con toast, cierra modal y recarga salas (Promise<void>).
   * ¿Para qué nos sirve?: Permitir dar de baja una sala desde el modal de edición protegiendo contra borrados accidentales.
   */
  async eliminar() {
    if (!this.currentId()) return;
    
    if (confirm("¿Estás seguro de que deseas eliminar esta sala? Se perderán las butacas configuradas.")) {
      const { error } = await this.supabase.client.from('rooms').delete().eq('id', this.currentId());
      if (error) {
        this.toast.error("Error al eliminar la sala.");
      } else {
        this.toast.success("Sala eliminada exitosamente.");
        this.cerrarModal();
        await this.cargarSalas();
      }
    }
  }
}

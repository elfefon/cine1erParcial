import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RolesService } from '../../../core/services/roles.service';
import { ToastService } from '../../../core/services/toast.service';
import { RolConfig, SECCIONES_ADMIN_CATALOGO, SeccionAdmin } from '../../../models/rol.interface';

/**
 * ¿Qué hace?: Componente de gestión de roles personalizados, permisos por sección administrativa y asignación de roles a usuarios.
 * ¿Qué necesita y qué devuelve?: Inyecta RolesService y ToastService; administra señales de formulario de rol, listado de usuarios y filtros.
 * ¿Para qué nos sirve?: Configurar qué secciones del panel puede operar cada rol personalizado y asignar perfiles a las cuentas registradas.
 */
@Component({
  selector: 'app-roles',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './roles.component.html',
  styleUrl: './roles.component.css'
})
export class RolesComponent implements OnInit {
  rolesService = inject(RolesService);
  private toastService = inject(ToastService);

  seccionesCatalogo = SECCIONES_ADMIN_CATALOGO;

  // Formulario de Rol
  editandoId = signal<string | null>(null);
  nombreRol = signal('');
  descripcionRol = signal('');
  permisosSeleccionados = signal<SeccionAdmin[]>(['reportes']);
  guardandoRol = signal(false);

  // Gestión de usuarios y asignación de roles
  usuarios = signal<any[]>([]);
  cargandoUsuarios = signal(false);
  filtroUsuario = signal('');
  rolesPorUsuario = signal<Record<string, string>>({});
  asignandoUserId = signal<string | null>(null);

  /**
   * ¿Qué hace?: Filtra de forma reactiva la lista de usuarios según el texto ingresado en el buscador.
   * ¿Qué necesita y qué devuelve?: Lee filtroUsuario() y usuarios() sin parámetros; devuelve un arreglo filtrado de usuarios por nombre, apellido, username, email o rol.
   * ¿Para qué nos sirve?: Permitir localizar rápidamente un usuario dentro de la tabla para actualizar su rol asignado.
   */
  usuariosFiltrados = computed(() => {
    const q = this.filtroUsuario().trim().toLowerCase();
    const lista = this.usuarios();
    if (!q) return lista;
    return lista.filter(u =>
      (u.nombre || '').toLowerCase().includes(q) ||
      (u.apellido || '').toLowerCase().includes(q) ||
      (u.username || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.role || '').toLowerCase().includes(q)
    );
  });

  /**
   * ¿Qué hace?: Carga los roles desde la base de datos y obtiene la lista inicial de usuarios al montar el componente.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; invoca rolesService.cargarRolesDesdeDB y cargarUsuarios de forma asíncrona (Promise<void>).
   * ¿Para qué nos sirve?: Inicializar la vista de administración de permisos y usuarios con datos sincronizados del backend.
   */
  async ngOnInit() {
    await this.rolesService.cargarRolesDesdeDB();
    await this.cargarUsuarios();
  }

  /**
   * ¿Qué hace?: Obtiene los usuarios registrados y construye el mapa inicial de rol seleccionado por cada identificador de usuario.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; actualiza cargandoUsuarios, usuarios y rolesPorUsuario con fallback 'cliente' (Promise<void>).
   * ¿Para qué nos sirve?: Poblar la tabla de cuentas y sincronizar los selectores de rol con el rol actual de cada usuario.
   */
  async cargarUsuarios() {
    this.cargandoUsuarios.set(true);
    try {
      const data = await this.rolesService.obtenerUsuarios();
      this.usuarios.set(data);
      const mapa: Record<string, string> = {};
      for (const u of data) {
        mapa[u.id] = u.role || 'cliente';
      }
      this.rolesPorUsuario.set(mapa);
    } finally {
      this.cargandoUsuarios.set(false);
    }
  }

  /**
   * ¿Qué hace?: Comprueba si una sección administrativa está actualmente marcada en el formulario del rol.
   * ¿Qué necesita y qué devuelve?: Recibe seccion de tipo SeccionAdmin y consulta permisosSeleccionados(); devuelve un boolean.
   * ¿Para qué nos sirve?: Reflejar el estado activo o inactivo de cada permiso en los checkboxes o botones del formulario.
   */
  tienePermisoSeleccionado(seccion: SeccionAdmin): boolean {
    return this.permisosSeleccionados().includes(seccion);
  }

  /**
   * ¿Qué hace?: Agrega o quita una sección administrativa dentro de la lista de permisos seleccionados del formulario.
   * ¿Qué necesita y qué devuelve?: Recibe seccion de tipo SeccionAdmin; actualiza la señal permisosSeleccionados sin devolver valor.
   * ¿Para qué nos sirve?: Permitir al administrador personalizar dinámicamente a qué secciones tendrá acceso un rol.
   */
  togglePermiso(seccion: SeccionAdmin) {
    this.permisosSeleccionados.update(actuales => {
      if (actuales.includes(seccion)) {
        return actuales.filter(s => s !== seccion);
      }
      return [...actuales, seccion];
    });
  }

  /**
   * ¿Qué hace?: Rellena el formulario con una plantilla predefinida para crear un rol de analista limitado a reportes.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; establece nombreRol, descripcionRol y permisosSeleccionados(['reportes']) sin devolver valor.
   * ¿Para qué nos sirve?: Agilizar el alta de un rol de solo lectura sobre métricas y reportes con un clic.
   */
  aplicarPlantillaSoloReportes() {
    this.nombreRol.set('analista_reportes');
    this.descripcionRol.set('Acceso exclusivo a la sección de Reportes y métricas del cine');
    this.permisosSeleccionados.set(['reportes']);
  }

  /**
   * ¿Qué hace?: Carga los datos de un rol personalizado en el formulario para su edición, bloqueando los roles base del sistema.
   * ¿Qué necesita y qué devuelve?: Recibe rol de tipo RolConfig; muestra advertencia si es_sistema es true o rellena las señales del formulario.
   * ¿Para qué nos sirve?: Permitir modificar el nombre, descripción o permisos de roles creados por el administrador sin alterar los del sistema.
   */
  editarRol(rol: RolConfig) {
    if (rol.es_sistema) {
      this.toastService.warning('Los roles base del sistema no se pueden modificar, pero podés crear roles personalizados.');
      return;
    }
    this.editandoId.set(rol.id || null);
    this.nombreRol.set(rol.nombre);
    this.descripcionRol.set(rol.descripcion);
    this.permisosSeleccionados.set([...rol.permisos]);
  }

  /**
   * ¿Qué hace?: Restablece el estado del formulario de roles saliendo del modo edición.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; limpia editandoId, nombreRol, descripcionRol y deja permisosSeleccionados en ['reportes'].
   * ¿Para qué nos sirve?: Descartar cambios en curso o preparar el formulario para crear un rol nuevo.
   */
  cancelarEdicion() {
    this.editandoId.set(null);
    this.nombreRol.set('');
    this.descripcionRol.set('');
    this.permisosSeleccionados.set(['reportes']);
  }

  /**
   * ¿Qué hace?: Valida nombre y permisos seleccionados y guarda o actualiza un rol personalizado mediante RolesService.
   * ¿Qué necesita y qué devuelve?: Lee editandoId, nombreRol, descripcionRol y permisosSeleccionados; muestra toast y limpia formulario si tiene éxito (Promise<void>).
   * ¿Para qué nos sirve?: Persistir definiciones de roles personalizados y controlar el estado de carga durante el guardado.
   */
  async guardarRol() {
    if (!this.nombreRol().trim()) {
      this.toastService.warning('Ingresá un nombre para el rol.');
      return;
    }
    if (this.permisosSeleccionados().length === 0) {
      this.toastService.warning('Seleccioná al menos una sección del panel de administración para este rol.');
      return;
    }

    this.guardandoRol.set(true);
    try {
      const res = await this.rolesService.guardarRol({
        id: this.editandoId() || undefined,
        nombre: this.nombreRol(),
        descripcion: this.descripcionRol() || 'Rol personalizado de administración',
        permisos: this.permisosSeleccionados()
      });

      if (res.ok) {
        this.toastService.success(res.mensaje);
        this.cancelarEdicion();
      } else {
        this.toastService.error(res.mensaje);
      }
    } finally {
      this.guardandoRol.set(false);
    }
  }

  /**
   * ¿Qué hace?: Elimina un rol personalizado tras confirmar la acción, ignorando roles base del sistema.
   * ¿Qué necesita y qué devuelve?: Recibe rol de tipo RolConfig; llama a rolesService.eliminarRol y notifica el resultado con ToastService (Promise<void>).
   * ¿Para qué nos sirve?: Retirar roles personalizados que ya no se necesiten protegiendo los roles nativos de la aplicación.
   */
  async eliminarRol(rol: RolConfig) {
    if (rol.es_sistema) return;
    if (!confirm(`¿Seguro que querés eliminar el rol "${rol.nombre}"?`)) return;

    const res = await this.rolesService.eliminarRol(rol.nombre);
    if (res.ok) {
      this.toastService.success(res.mensaje);
    } else {
      this.toastService.error(res.mensaje);
    }
  }

  /**
   * ¿Qué hace?: Registra en el mapa temporal el rol seleccionado en el desplegable correspondiente a un usuario.
   * ¿Qué necesita y qué devuelve?: Recibe userId (string) y event (Event); actualiza la señal rolesPorUsuario sin devolver valor.
   * ¿Para qué nos sirve?: Capturar la elección pendiente del selector antes de pulsar el botón de asignar rol.
   */
  onCambioRolSelect(userId: string, event: Event) {
    const val = (event.target as HTMLSelectElement).value;
    this.rolesPorUsuario.update(m => ({ ...m, [userId]: val }));
  }

  /**
   * ¿Qué hace?: Persiste en la base de datos el nuevo rol elegido para un usuario y actualiza la lista local en memoria.
   * ¿Qué necesita y qué devuelve?: Recibe el objeto usuario; lee rolesPorUsuario(), invoca rolesService.asignarRolAUsuario y muestra toast (Promise<void>).
   * ¿Para qué nos sirve?: Aplicar cambios de permisos de un usuario específico y reflejar de inmediato su nuevo rol en la tabla.
   */
  async asignarRol(usuario: any) {
    const nuevoRol = this.rolesPorUsuario()[usuario.id] || usuario.role;
    this.asignandoUserId.set(usuario.id);
    try {
      const res = await this.rolesService.asignarRolAUsuario(usuario.id, nuevoRol);
      if (res.ok) {
        this.toastService.success(`${res.mensaje} (${usuario.nombre} ${usuario.apellido} → ${nuevoRol})`);
        this.usuarios.update(lista =>
          lista.map(u => (u.id === usuario.id ? { ...u, role: nuevoRol } : u))
        );
      } else {
        this.toastService.error(res.mensaje);
      }
    } finally {
      this.asignandoUserId.set(null);
    }
  }

  /**
   * ¿Qué hace?: Convierte el identificador interno de una sección administrativa en su etiqueta legible con ícono.
   * ¿Qué necesita y qué devuelve?: Recibe id de tipo SeccionAdmin y busca en seccionesCatalogo; devuelve un string formateado o el id original.
   * ¿Para qué nos sirve?: Mostrar nombres descriptivos e íconos claros en los badges de permisos de cada rol.
   */
  obtenerEtiquetaSeccion(id: SeccionAdmin): string {
    const sec = this.seccionesCatalogo.find(s => s.id === id);
    return sec ? `${sec.icono} ${sec.label}` : id;
  }
}

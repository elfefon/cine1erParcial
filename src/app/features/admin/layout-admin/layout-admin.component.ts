import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive, Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { RolesService } from '../../../core/services/roles.service';
import { PropuestasService } from '../../../core/services/propuestas.service';
import { SeccionAdmin } from '../../../models/rol.interface';

/**
 * ¿Qué hace?: Componente contenedor del panel de administración que coordina la navegación lateral, permisos y sesión.
 * ¿Qué necesita y qué devuelve?: Inyecta AuthService, RolesService, PropuestasService y Router; gestiona estado reactivo para la vista.
 * ¿Para qué nos sirve?: Proveer la estructura visual común y el control de acceso por rol a todas las secciones administrativas.
 */
@Component({
  selector: 'app-layout-admin',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './layout-admin.component.html',
  styleUrl: './layout-admin.component.css'
})
export class LayoutAdminComponent implements OnInit {
  authService = inject(AuthService);
  rolesService = inject(RolesService);
  propuestasService = inject(PropuestasService);
  private router = inject(Router);
  
  isSidebarOpen = signal(false);

  /**
   * ¿Qué hace?: Calcula de forma reactiva cuántas propuestas de cartelera están en estado pendiente.
   * ¿Qué necesita y qué devuelve?: Lee la señal propuestas de PropuestasService sin parámetros; devuelve un number con el total filtrado.
   * ¿Para qué nos sirve?: Mostrar en la barra lateral el badge actualizado con las propuestas que esperan aprobación.
   */
  propuestasPendientesCount = computed(() =>
    this.propuestasService.propuestas().filter(p => p.estado === 'pendiente').length
  );

  /**
   * ¿Qué hace?: Carga la configuración de roles y las propuestas al inicializar el layout administrativo.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; invoca métodos asíncronos de RolesService y PropuestasService (Promise<void>).
   * ¿Para qué nos sirve?: Asegurar que los permisos y los contadores del menú estén actualizados apenas entra el administrador.
   */
  async ngOnInit() {
    await this.rolesService.cargarRolesDesdeDB();
    await this.propuestasService.obtenerTodasLasPropuestas();
  }

  /**
   * ¿Qué hace?: Verifica si el usuario actual cuenta con permiso para acceder a una sección administrativa.
   * ¿Qué necesita y qué devuelve?: Recibe seccion de tipo SeccionAdmin y consulta el rol en authService.usuarioActual(); devuelve boolean.
   * ¿Para qué nos sirve?: Mostrar u ocultar dinámicamente los accesos del menú lateral según los permisos del rol activo.
   */
  tieneAccesoSeccion(seccion: SeccionAdmin): boolean {
    const rol = this.authService.usuarioActual()?.role;
    return this.rolesService.tienePermiso(rol, seccion);
  }

  /**
   * ¿Qué hace?: Alterna la visibilidad de la barra lateral entre abierta y cerrada.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; invierte el valor booleano de la señal isSidebarOpen sin devolver valor.
   * ¿Para qué nos sirve?: Permitir desplegar u ocultar el menú lateral desde el botón de navegación en dispositivos móviles.
   */
  toggleSidebar() {
    this.isSidebarOpen.update(v => !v);
  }

  /**
   * ¿Qué hace?: Cierra explícitamente la barra lateral dejando su estado en falso.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; asigna false a la señal isSidebarOpen sin devolver valor.
   * ¿Para qué nos sirve?: Contraer automáticamente el menú móvil después de que el usuario elige una ruta del panel.
   */
  closeSidebar() {
    this.isSidebarOpen.set(false);
  }

  /**
   * ¿Qué hace?: Finaliza la sesión del usuario autenticado y redirige a la pantalla de login.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; ejecuta authService.signOut() y navega a '/login' (Promise<void>).
   * ¿Para qué nos sirve?: Permitir cerrar la sesión administrativa de forma segura desde el panel.
   */
  async logout() {
    await this.authService.signOut();
    this.router.navigate(['/login']);
  }
}

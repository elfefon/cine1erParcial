import { Component, OnInit, inject, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PropuestasService } from '../../../../../core/services/propuestas.service';

/**
 * ¿Qué hace?: Renderiza el menú principal de gestión de películas con accesos a funciones, catálogo, propuestas y secciones de portada.
 * ¿Qué necesita y qué devuelve?: Inyecta PropuestasService e implementa OnInit; expone el contador reactivo pendientesCount para la vista.
 * ¿Para qué nos sirve?: Ofrecer el punto central de navegación del módulo y alertar visualmente cuántas propuestas de clientes esperan revisión.
 */
@Component({
  selector: 'app-gp-menu',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './gp-menu.html'
})
export class GpMenuComponent implements OnInit {
  propuestasService = inject(PropuestasService);

  /**
   * ¿Qué hace?: Calcula la cantidad total de propuestas de películas enviadas por clientes que aún siguen en estado 'pendiente'.
   * ¿Qué necesita y qué devuelve?: Lee el signal propuestas de PropuestasService; devuelve un number con el conteo de pendientes.
   * ¿Para qué nos sirve?: Mostrar el indicador numérico de propuestas pendientes directamente sobre el botón del menú principal.
   */
  pendientesCount = computed(() =>
    this.propuestasService.propuestas().filter(p => p.estado === 'pendiente').length
  );

  /**
   * ¿Qué hace?: Carga todas las propuestas de películas al iniciar el menú para actualizar el estado en el servicio.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros; devuelve Promise<void> tras invocar obtenerTodasLasPropuestas() en PropuestasService.
   * ¿Para qué nos sirve?: Garantizar que el contador pendientesCount muestre el valor real apenas el administrador entra al menú.
   */
  async ngOnInit() {
    await this.propuestasService.obtenerTodasLasPropuestas();
  }
}

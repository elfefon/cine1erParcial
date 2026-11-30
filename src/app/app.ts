import { Component, signal, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SupabaseService } from './core/services/supabase.service';
import { ToastContainerComponent } from './shared/components/toast-container/toast-container';

/**
 * ¿Qué hace?: Define el componente raíz de la aplicación que aloja el `<router-outlet>` principal y el contenedor global de notificaciones toast.
 * ¿Qué necesita y qué devuelve?: Inyecta `SupabaseService` y mantiene el signal `title`; renderiza su plantilla `app.html` sin recibir inputs externos.
 * ¿Para qué nos sirve?: Actúa como carcasa base (`<app-root>`) sobre la que se muestran todas las vistas y alertas flotantes en el HTML.
 */
@Component({
  imports: [RouterOutlet, ToastContainerComponent],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('Cine1erParcial');

  private supabase = inject(SupabaseService);

  // 🔹 Si tenés un botón o método en tu componente principal,
  //    puedes llamar a este método para hacer la carga.
  /**
   * ¿Qué hace?: Ejecuta la lógica inicial del componente raíz; actualmente mantiene comentadas las llamadas puntuales para poblar películas y próximos estrenos en Supabase.
   * ¿Qué necesita y qué devuelve?: No recibe parámetros y dispone de la instancia privada `supabase`; devuelve `void`.
   * ¿Para qué nos sirve?: Deja preparado el ciclo de vida de arranque del componente raíz por si se requiere disparar tareas iniciales al abrir la aplicación.
   */
  ngOnInit(): void {
    //funcion para poblar peliculas en bdd (usar solo una vez para no duplicar las peliculas en la bdd)
    //this.supabase.poblarBaseDeDatos();

    //funcion para poblar proximos estrenos (usar solo una vez para no duplicar las peliculas en la bdd)
    //this.supabase.poblarProximosEstrenos();
  }
}

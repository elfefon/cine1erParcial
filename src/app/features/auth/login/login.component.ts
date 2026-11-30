import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

/**
 * ¿Qué hace?: Componente standalone encargado del inicio de sesión mediante un formulario reactivo con correo y contraseña.
 * ¿Qué necesita y qué devuelve?: Recibe: credenciales ingresadas en loginForm. Devuelve: actualiza error o redirige al usuario a '/' tras autenticarse.
 * ¿Para qué nos sirve?: Permitir que los clientes y empleados registrados inicien sesión contra Supabase en la aplicación.
 */
@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);

  loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required]
  });

  error: string | null = null;

  /**
   * ¿Qué hace?: Valida el formulario de inicio de sesión, limpia errores previos y autentica al usuario mediante AuthService.
   * ¿Qué necesita y qué devuelve?: Recibe: email y password desde loginForm. Devuelve: Promise<void>, redirige a '/' o asigna un mensaje en error.
   * ¿Para qué nos sirve?: Procesar el envío del formulario de login y manejar tanto el acceso exitoso como las credenciales inválidas.
   */
  async onSubmit() {
    if (this.loginForm.valid) {
      try {
        this.error = null;
        const { email, password } = this.loginForm.getRawValue();
        await this.authService.signIn(email, password);
        this.router.navigate(['/']);
      } catch (err: any) {
        this.error = err.message || 'Error al iniciar sesión';
      }
    }
  }
}

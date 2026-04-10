import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../services/api';
import { Router } from '@angular/router';
import { Auth, createUserWithEmailAndPassword } from '@angular/fire/auth';
import { Database, ref, set } from '@angular/fire/database';

const ADMIN_CORREO = 'lnunezibarra@gmail.com';

@Component({
  selector: 'app-registro',
  standalone: true,
  imports: [FormsModule, CommonModule, RouterLink],
  templateUrl: './registro.html',
  styleUrl: './registro.css'
})
export class Registro {

  usuario = {
    nombre: '',
    correo: '',
    celular: '',
    password: ''
  };

  esAdmin = false;
  confirmarPassword = '';
  password2Admin = '';
  mensaje = '';
  mensajeTipo: 'error' | 'info' | 'ok' = 'error';
  cargando = false;

  constructor(
    private auth: Auth,
    private db: Database,
    private api: ApiService,
    private router: Router
  ) {}

  onCorreoChange() {
    this.esAdmin = this.usuario.correo.toLowerCase().trim() === ADMIN_CORREO;
    this.mensaje = '';
  }

  async registrar() {
    if (this.esAdmin) {
      await this.registrarAdmin();
    } else {
      this.registrarUsuario();
    }
  }

  private async registrarAdmin() {
    const nombre    = this.usuario.nombre.trim();
    const correo    = this.usuario.correo.trim().toLowerCase();
    const celular   = this.usuario.celular.trim();
    const password  = this.usuario.password.trim();
    const confirmar = this.confirmarPassword.trim();
    const password2 = this.password2Admin.trim();

    if (!nombre || !correo || !celular || !password || !confirmar || !password2) {
      this.mostrarMensaje('Complete todos los campos', 'error');
      return;
    }
    if (password !== confirmar) {
      this.mostrarMensaje('Las contraseñas no coinciden', 'error');
      return;
    }
    if (password.length < 6) {
      this.mostrarMensaje('La contraseña Firebase debe tener al menos 6 caracteres', 'error');
      return;
    }
    if (password2.length < 6) {
      this.mostrarMensaje('La segunda contraseña debe tener al menos 6 caracteres', 'error');
      return;
    }

    this.cargando = true;
    this.mensaje  = '';

    try {
      // 1️⃣ Crear cuenta en Firebase Auth
      const credencial = await createUserWithEmailAndPassword(this.auth, correo, password);
      const uid = credencial.user.uid;

      // 2️⃣ Guardar TODO en Firebase Realtime Database
      await set(ref(this.db, `admins/${uid}`), {
        uid,
        nombre,
        correo,
        celular,
        rol:       'admin',
        password,   // ← contraseña Firebase
        password2,  // ← segunda contraseña del panel
        creadoEn:  Date.now()
      });

      // 3️⃣ Avisar al backend (sin contraseñas)
      this.api.registro({
        nombre,
        correo,
        celular,
        rol: 'admin',
        uid
      }).subscribe({
        next: (res: any) => {
          if (res.error) {
            // Firebase ya guardó, igual redirigimos
            this.mostrarMensaje('¡Cuenta creada! Redirigiendo...', 'ok');
            this.cargando = false;
            setTimeout(() => this.router.navigate(['/Login']), 1800);
            return;
          }
          this.mostrarMensaje('¡Cuenta de administrador creada correctamente!', 'ok');
          this.cargando = false;
          setTimeout(() => this.router.navigate(['/Login']), 1800);
        },
        error: () => {
          // Firebase ya guardó bien, igual redirigimos
          this.mostrarMensaje('¡Cuenta creada! Redirigiendo...', 'ok');
          this.cargando = false;
          setTimeout(() => this.router.navigate(['/Login']), 1800);
        }
      });

    } catch (err: any) {
      const errores: Record<string, string> = {
        'auth/email-already-in-use': 'Ese correo ya fue registrado. Inicie sesión directamente.',
        'auth/weak-password'       : 'La contraseña debe tener al menos 6 caracteres.',
        'auth/invalid-email'       : 'El correo no tiene un formato válido.',
        'auth/missing-password'    : 'Debe ingresar una contraseña.'
      };
      this.mostrarMensaje(
        errores[err?.code] ?? 'Error al crear cuenta en Firebase.',
        'error'
      );
      this.cargando = false;
    }
  }

  // Usuario normal → solo MongoDB, Firebase no se toca
  private registrarUsuario() {
    const { nombre, correo, celular, password } = this.usuario;

    if (!nombre.trim() || !correo.trim() || !celular.trim() || !password.trim()) {
      this.mostrarMensaje('Complete todos los campos', 'error');
      return;
    }
    if (password.trim().length < 6) {
      this.mostrarMensaje('La contraseña debe tener al menos 6 caracteres', 'error');
      return;
    }

    this.cargando = true;
    this.mensaje  = '';

    this.api.registro({ nombre, correo, celular, password }).subscribe({
      next: (res: any) => {
        if (res.error) {
          this.mostrarMensaje(res.error, 'error');
          this.cargando = false;
          return;
        }
        sessionStorage.clear();
        this.mostrarMensaje('¡Usuario creado! Redirigiendo...', 'ok');
        this.cargando = false;
        setTimeout(() => this.router.navigate(['/Login']), 1800);
      },
      error: () => {
        this.mostrarMensaje('Error al conectar con el servidor', 'error');
        this.cargando = false;
      }
    });
  }

  private mostrarMensaje(texto: string, tipo: 'error' | 'info' | 'ok') {
    this.mensaje     = texto;
    this.mensajeTipo = tipo;
  }
}
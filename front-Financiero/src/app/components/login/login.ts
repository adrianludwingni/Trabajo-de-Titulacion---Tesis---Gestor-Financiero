import { Component, ChangeDetectorRef, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../services/api';
import { Router } from '@angular/router';
import { Auth, signInWithEmailAndPassword } from '@angular/fire/auth';
import { Database, ref, get } from '@angular/fire/database';

const ADMIN_CORREO = 'lnunezibarra@gmail.com';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, CommonModule, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Login {

  loginData = {
    correo: '',
    password: '',
    password2: ''
  };

  mostrarPassword2 = false;
  mensaje = '';
  cargando = false;

  constructor(
    private auth: Auth,
    private db: Database,
    private api: ApiService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  async login() {
    const correo   = this.loginData.correo.trim().toLowerCase();
    const password = this.loginData.password.trim();

    if (!correo || !password) {
      this.mensaje = 'Complete correo y contraseña';
      this.cdr.detectChanges();
      return;
    }

    this.mensaje = '';
    this.cargando = true;
    this.cdr.detectChanges();

    if (correo === ADMIN_CORREO) {
      await this.loginAdmin(correo, password);
    } else {
      this.loginUsuario();
    }
  }

  // ── ADMIN ─────────────────────────────
  private async loginAdmin(correo: string, password: string) {
    try {
      const credencial = await signInWithEmailAndPassword(this.auth, correo, password);
      const uid = credencial.user.uid;

      const snapshot = await get(ref(this.db, `admins/${uid}`));

      if (!snapshot.exists()) {
        this.setError('No se encontraron datos del administrador');
        return;
      }

      const adminData = snapshot.val();

      if (adminData.password2 && !this.mostrarPassword2) {
        this.mostrarPassword2 = true;
        this.setError('Ingrese la segunda contraseña del panel');
        return;
      }

      if (adminData.password2) {
        const password2Ingresada = this.loginData.password2.trim();

        if (!password2Ingresada) {
          this.setError('Ingrese la segunda contraseña');
          return;
        }

        if (password2Ingresada !== adminData.password2) {
          this.setError('La segunda contraseña es incorrecta');
          return;
        }
      }

      sessionStorage.clear();
      sessionStorage.setItem('usuario_id', uid);
      sessionStorage.setItem('rol', 'admin');
      sessionStorage.setItem('nombre', adminData.nombre ?? '');
      sessionStorage.setItem('correo', adminData.correo ?? '');
      sessionStorage.setItem('celular', adminData.celular ?? '');

      this.mensaje = '¡Bienvenido administrador!';
      this.cargando = false;
      this.cdr.detectChanges();

      setTimeout(() => this.router.navigate(['/admin']), 1200);

    } catch (err: any) {
      const errores: Record<string, string> = {
        'auth/user-not-found'     : 'No existe una cuenta con ese correo',
        'auth/wrong-password'     : 'Contraseña incorrecta',
        'auth/invalid-email'      : 'El correo no tiene un formato válido',
        'auth/user-disabled'      : 'Esta cuenta ha sido desactivada',
        'auth/too-many-requests'  : 'Demasiados intentos. Intente más tarde',
        'auth/invalid-credential' : 'Correo o contraseña incorrectos'
      };

      this.setError(errores[err?.code] ?? 'Error de autenticación');
    }
  }

  // ── USUARIO NORMAL ─────────────────────
  private loginUsuario() {
    this.api.login(this.loginData).subscribe({
      next: (res: any) => {
        sessionStorage.clear();
        sessionStorage.setItem('usuario_id', res.usuario_id);
        sessionStorage.setItem('rol', res.rol);
        sessionStorage.setItem('nombre', res.nombre);
        sessionStorage.setItem('correo', res.correo);

        this.cargando = false;
        this.cdr.detectChanges();

        this.router.navigate(['/pantalla2']);
      },
      error: (err) => {
        const detalle = err?.error?.detail || '';

        const mensajes: Record<string, string> = {
          'Credenciales incorrectas': 'Correo o contraseña incorrectos'
        };

        setTimeout(() => {
          this.setError(mensajes[detalle] ?? detalle ?? 'Error al conectar con el servidor');
        }, 400);
      }
    });
  }

  private setError(msg: string) {
    this.mensaje = msg;
    this.cargando = false;
    this.cdr.detectChanges();
  }
}
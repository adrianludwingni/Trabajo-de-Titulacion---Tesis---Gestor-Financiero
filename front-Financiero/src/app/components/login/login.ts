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

    this.cargando = true;
    this.mensaje  = '';
    this.cdr.detectChanges();

    if (correo === ADMIN_CORREO) {
      await this.loginAdmin(correo, password);
    } else {
      this.loginUsuario();
    }
  }

  // ── ADMIN: Firebase Auth + Realtime Database ──────────────────
  private async loginAdmin(correo: string, password: string) {
    try {
      // 1️⃣ Verificar en Firebase Auth
      const credencial = await signInWithEmailAndPassword(this.auth, correo, password);
      const uid = credencial.user.uid;

      // 2️⃣ Obtener datos del admin desde Realtime Database
      const snapshot = await get(ref(this.db, `admins/${uid}`));

      if (!snapshot.exists()) {
        this.mensaje  = 'No se encontraron datos del administrador';
        this.cargando = false;
        this.cdr.detectChanges();
        return;
      }

      const adminData = snapshot.val();

      // 3️⃣ Si tiene password2 y aún no se ha mostrado el campo → pedirla
      if (adminData.password2 && !this.mostrarPassword2) {
        this.mostrarPassword2 = true;
        this.mensaje  = 'Ingrese la segunda contraseña del panel';
        this.cargando = false;
        this.cdr.detectChanges();
        return;
      }

      // 4️⃣ Validar password2
      if (adminData.password2) {
        const password2Ingresada = this.loginData.password2.trim();

        if (!password2Ingresada) {
          this.mensaje  = 'Ingrese la segunda contraseña';
          this.cargando = false;
          this.cdr.detectChanges();
          return;
        }

        if (password2Ingresada !== adminData.password2) {
          this.mensaje  = 'La segunda contraseña es incorrecta';
          this.cargando = false;
          this.cdr.detectChanges();
          return;
        }
      }

      // 5️⃣ Todo correcto → guardar sesión y redirigir
      sessionStorage.clear();
      sessionStorage.setItem('usuario_id', uid);      sessionStorage.setItem('rol',     'admin');
      sessionStorage.setItem('nombre',  adminData.nombre  ?? '');
      sessionStorage.setItem('correo',  adminData.correo  ?? '');
      sessionStorage.setItem('celular', adminData.celular ?? '');

      this.mensaje  = '¡Bienvenido administrador!';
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
      this.mensaje  = errores[err?.code] ?? 'Error de autenticación';
      this.cargando = false;
      this.cdr.detectChanges();
    }
  }

  // ── USUARIO NORMAL: solo MongoDB ──────────────────────────────
  private loginUsuario() {
    this.api.login(this.loginData).subscribe({
      next: (res: any) => {
        sessionStorage.clear();
        sessionStorage.setItem('usuario_id', res.usuario_id);
        sessionStorage.setItem('rol',        res.rol);
        sessionStorage.setItem('nombre',     res.nombre);
        sessionStorage.setItem('correo',     res.correo);

        this.cargando = false;
        this.cdr.detectChanges();
        this.router.navigate(['/pantalla2']);
      },
      error: (err) => {
        const detalle = err?.error?.detail || '';
        const mensajes: Record<string, string> = {
          'Credenciales incorrectas': 'Correo o contraseña incorrectos'
        };
        this.mensaje  = mensajes[detalle] ?? detalle ?? 'Error al conectar con el servidor';
        this.cargando = false;
        this.cdr.detectChanges();
      }
    });
  }
}
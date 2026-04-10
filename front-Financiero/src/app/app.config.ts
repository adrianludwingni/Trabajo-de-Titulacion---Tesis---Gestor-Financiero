import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideFirebaseApp, initializeApp } from '@angular/fire/app';
import { provideAuth, getAuth } from '@angular/fire/auth';
import { provideDatabase, getDatabase } from '@angular/fire/database'; // ← agregado
import { routes } from './app.routes';

const firebaseConfig = {
  apiKey: 'AIzaSyDOaa_P6kf_wrVLhdTHHgpV51uCifwWhJ0',
  authDomain: 'app-tesis-851df.firebaseapp.com',
  databaseURL: 'https://app-tesis-851df-default-rtdb.firebaseio.com',
  projectId: 'app-tesis-851df',
  storageBucket: 'app-tesis-851df.firebasestorage.app',
  messagingSenderId: '572105743398',
  appId: '1:572105743398:web:b6e996dcc7f5f90c375ae7'
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes),
    provideHttpClient(),
    provideFirebaseApp(() => initializeApp(firebaseConfig)),
    provideAuth(() => getAuth()),
    provideDatabase(() => getDatabase()), 
  ]
};
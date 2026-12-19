/**
 * Quote request page: the customer describes a custom piece and uploads up to 3 reference images.
 */
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, WHATSAPP } from './services';
import { PHONE_ERROR, PHONE_HINT, normalizePhone } from './phone';
@Component({
  standalone: true,
  imports: [FormsModule],
  template: ` <main style="max-width:640px">
    <header class="sec-head">
      <h2>Pide tu cotización</h2>
      <p>
        Cuéntanos qué quieres crear y sube una o más imágenes de referencia. Te responderemos por WhatsApp con
        el precio y el tiempo de entrega.
      </p>
    </header>
    @if (sent()) {
      <div class="panel" style="text-align:center">
        <h3>¡Solicitud enviada!</h3>
        <p>Revisaremos tu referencia y te escribiremos por WhatsApp.</p>
        <a class="btn" [href]="'https://wa.me/' + wa">Escribir por WhatsApp</a>
      </div>
    } @else {
      <div class="panel">
        <label>Nombre completo<input [(ngModel)]="f.name" autocomplete="name" /></label>
        <label
          >Celular (WhatsApp)<input
            [(ngModel)]="f.phone"
            inputmode="tel"
            autocomplete="tel"
            placeholder="941 411 955  o  +1 831 555 1234"
          /><small>{{ phoneHint }}</small></label
        >
        <label>Correo (opcional)<input [(ngModel)]="f.email" type="email" autocomplete="email" /></label>
        <label
          >¿Qué quieres crear?<textarea
            [(ngModel)]="f.description"
            rows="5"
            maxlength="1500"
            placeholder="Ej.: un funko de mi perro, tamaño 10 cm, para regalo en diciembre"
          ></textarea>
        </label>
        <label
          >Imágenes de referencia (hasta 3, máx. 5 MB cada una)<input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            (change)="pick($any($event.target).files)"
        /></label>
        @if (files.length) {
          <ul class="files">
            @for (x of files; track x.name) {
              <li>{{ x.name }}</li>
            }
          </ul>
        }
        @if (error()) {
          <p role="alert" class="err">{{ error() }}</p>
        }
        <p>
          <button class="btn" type="button" (click)="send()" [disabled]="busy()">Enviar solicitud</button>
        </p>
      </div>
    }
  </main>`,
})
export class Cotizar {
  api = inject(Api);
  wa = WHATSAPP;
  phoneHint = PHONE_HINT;
  files: File[] = [];
  f = { name: '', phone: '', email: '', description: '' };
  error = signal('');
  busy = signal(false);
  sent = signal(false);
  pick(list: FileList | null) {
    this.files = Array.from(list ?? []).slice(0, 3);
    this.error.set(
      this.files.some((x) => x.size > 5 * 1024 * 1024) ? 'Cada imagen debe pesar menos de 5 MB.' : '',
    );
  }
  send() {
    if (this.f.name.trim().length < 2 || this.f.description.trim().length < 5) {
      this.error.set('Completa tu nombre y qué quieres crear.');
      return;
    }
    const phone = normalizePhone(this.f.phone);
    if (!phone) {
      this.error.set(PHONE_ERROR);
      return;
    }
    if (this.files.some((x) => x.size > 5 * 1024 * 1024)) return;
    const d = new FormData();
    Object.entries({ ...this.f, phone }).forEach(([k, v]) => d.append(k, v.trim()));
    this.files.forEach((x) => d.append('files', x));
    this.error.set('');
    this.busy.set(true);
    this.api.quote(d).subscribe({
      next: () => {
        this.sent.set(true);
        this.busy.set(false);
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(
          typeof e.error?.detail === 'string' ? e.error.detail : 'Revisa tus datos e inténtalo otra vez.',
        );
      },
    });
  }
}

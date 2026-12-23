/**
 * The customer's own order page, /pedido/<id>?t=<token>. Checkout lands here, and the same link goes in the
 * confirmation email and the WhatsApp message, so the customer can come back to pay, send the receipt or check
 * the status at any time. The token in the link is the key: no account needed.
 */
import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Api, OrderPage, WHATSAPP, money } from './services';
@Component({
  standalone: true,
  imports: [DatePipe, RouterLink],
  template: ` <main class="co">
    @if (order(); as o) {
      <header class="sec-head">
        <h2>Pedido #{{ o.id }}</h2>
        <p>
          <span class="st" [attr.data-s]="o.status">{{ label[o.status] }}</span>
        </p>
      </header>

      @if (o.status === 'pendiente' && !o.has_voucher) {
        <ol class="steps">
          <li class="step">
            <span class="n">1</span>
            <div>
              <h3>Paga el adelanto de {{ money(o.deposit) }}</h3>
              <p>
                Es el adelanto de tu pedido ({{ money(o.total) }}). El saldo de {{ money(o.balance) }} lo
                pagas al recibir o antes del envío.
              </p>
              <p class="payinfo">{{ o.pay_info }}</p>
              @if (o.payment_method !== 'transferencia') {
                <p>
                  <button class="btn alt" type="button" (click)="copy(phone)">
                    {{ copied() === phone ? 'Número copiado' : 'Copiar número ' + phone }}
                  </button>
                </p>
                @if (qr()) {
                  <img
                    class="qr"
                    src="/pagos/qr.png"
                    alt="Código QR para pagar"
                    width="200"
                    height="200"
                    (error)="qr.set(false)"
                  />
                }
              }
            </div>
          </li>
          <li class="step">
            <span class="n">2</span>
            <div>
              <h3>Envíanos la captura del pago</h3>
              <p>Por WhatsApp es lo más rápido: el mensaje ya va escrito, solo adjunta la captura.</p>
              <p>
                <a class="btn" [href]="wa(o)" target="_blank" rel="noopener"
                  >Enviar comprobante por WhatsApp</a
                >
              </p>
              <details class="alt-upload">
                <summary>¿No usas WhatsApp? Súbela aquí</summary>
                <label class="file"
                  >Captura del comprobante (JPG, PNG o WEBP)<input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    (change)="file = $any($event.target).files?.[0] ?? null"
                /></label>
                <p>
                  <button class="btn alt" type="button" (click)="upload(o)" [disabled]="busy()">
                    Subir comprobante
                  </button>
                </p>
              </details>
              @if (error()) {
                <p role="alert" class="err">{{ error() }}</p>
              }
            </div>
          </li>
          <li class="step">
            <span class="n">3</span>
            <div>
              <h3>Te confirmamos</h3>
              <p>
                {{ o.confirm_promise }} Te avisamos
                @if (o.has_email) {
                  por correo y
                }
                por WhatsApp para coordinar la entrega.
              </p>
              @if (o.expires_at) {
                <p class="note">
                  Si no recibimos el adelanto hasta el {{ o.expires_at | date: "EEEE d 'de' MMMM, HH:mm" }},
                  el pedido se cancela y los productos vuelven a estar disponibles.
                </p>
              }
            </div>
          </li>
        </ol>
      } @else {
        <div class="panel status-box" role="status">
          @switch (o.status) {
            @case ('pendiente') {
              <h3>¡Recibimos tu comprobante!</h3>
              <p>{{ o.confirm_promise }} Te escribimos por WhatsApp apenas lo verifiquemos.</p>
            }
            @case ('adelanto_pagado') {
              <h3>Adelanto confirmado</h3>
              <p>
                Ya estamos preparando tu pedido. Saldo pendiente: <strong>{{ money(o.balance) }}</strong>. Te
                escribimos por WhatsApp para coordinar la entrega.
              </p>
            }
            @case ('pagado') {
              <h3>Pagado completo</h3>
              <p>¡Gracias por tu compra, {{ o.first_name }}!</p>
            }
            @case ('cancelado') {
              <h3>Pedido cancelado</h3>
              <p>
                Si ya pagaste o aún lo quieres, escríbenos y lo vemos.
                <a
                  [href]="waText('Hola, quisiera consultar por mi pedido #' + o.id + '.')"
                  target="_blank"
                  rel="noopener"
                  >Escribir por WhatsApp</a
                >
              </p>
            }
          }
        </div>
      }

      <section class="panel order-sum">
        <h3>Resumen</h3>
        <ul>
          @for (i of o.items; track i.name) {
            <li>
              {{ i.qty }} × {{ i.name }} <span>{{ money(i.unit_price * i.qty) }}</span>
            </li>
          }
        </ul>
        <p>
          Total <strong>{{ money(o.total) }}</strong> · Adelanto {{ money(o.deposit) }} · Saldo
          {{ money(o.balance) }}
        </p>
      </section>
      <p class="note" style="text-align:center">
        Guarda esta página para volver a tu pedido.
        <button class="linklike" type="button" (click)="copy(href)">
          {{ copied() === href ? 'Enlace copiado' : 'Copiar enlace' }}
        </button>
      </p>
      <p style="text-align:center"><a routerLink="/catalogo">Seguir viendo el catálogo</a></p>
    } @else if (missing()) {
      <header class="sec-head"><h2>No encontramos tu pedido</h2></header>
      <div class="panel" style="max-width:520px;margin:auto;text-align:center">
        <p>Revisa que el enlace esté completo, o escríbenos y te ayudamos.</p>
        <p>
          <a
            class="btn"
            [href]="waText('Hola, no puedo abrir la página de mi pedido.')"
            target="_blank"
            rel="noopener"
            >Escribir por WhatsApp</a
          >
        </p>
      </div>
    } @else {
      <p role="status" style="text-align:center;padding:3rem 1rem">
        Cargando tu pedido…<br /><small class="note">La primera vez puede tardar hasta un minuto.</small>
      </p>
    }
  </main>`,
})
export class Pedido {
  api = inject(Api);
  route = inject(ActivatedRoute);
  money = money;
  phone = '941 411 955';
  label: Record<string, string> = {
    pendiente: 'Esperando adelanto',
    adelanto_pagado: 'Adelanto confirmado',
    pagado: 'Pagado completo',
    cancelado: 'Cancelado',
  };
  order = signal<OrderPage | null>(null);
  missing = signal(false);
  error = signal('');
  busy = signal(false);
  copied = signal('');
  qr = signal(true);
  file: File | null = null;
  id = Number(this.route.snapshot.paramMap.get('id'));
  token = this.route.snapshot.queryParamMap.get('t') ?? '';
  href = typeof location === 'undefined' ? '' : location.href;
  constructor() {
    this.load();
  }
  load() {
    this.api.orderPage(this.id, this.token).subscribe({
      next: (o) => this.order.set(o),
      error: (e) => {
        if (e.status === 404 || e.status === 422) this.missing.set(true);
        else setTimeout(() => this.load(), 5000); // the free server may still be waking up
      },
    });
  }
  waText(text: string) {
    return `https://wa.me/${WHATSAPP}?text=` + encodeURIComponent(text);
  }
  wa(o: OrderPage) {
    return this.waText(
      `Hola, soy ${o.first_name}. Pagué el adelanto de ${money(o.deposit)} de mi pedido #${o.id}. ` +
        `Te envío mi comprobante.\n${this.href}`,
    );
  }
  copy(text: string) {
    navigator.clipboard?.writeText(text === this.phone ? text.replace(/\D/g, '') : text).then(
      () => {
        this.copied.set(text);
        setTimeout(() => this.copied.set(''), 2500);
      },
      () => {
        /* sin permiso */
      },
    );
  }
  upload(o: OrderPage) {
    if (!this.file) {
      this.error.set('Elige primero la imagen de tu comprobante.');
      return;
    }
    this.error.set('');
    this.busy.set(true);
    this.api.voucher(o.id, this.token, this.file).subscribe({
      next: () => {
        this.busy.set(false);
        this.load();
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(
          typeof e.error?.detail === 'string'
            ? e.error.detail
            : 'No se pudo subir la imagen. Envíala por WhatsApp.',
        );
      },
    });
  }
}

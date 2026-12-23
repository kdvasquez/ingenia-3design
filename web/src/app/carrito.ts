/**
 * Checkout page: customer details and the order summary. After "Confirmar pedido" the customer goes to their own
 * order page (/pedido/<id>?t=<token>, see pedido.ts) with the payment instructions and the receipt upload.
 */
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, Cart, money } from './services';
import { PHONE_ERROR, PHONE_HINT, normalizePhone } from './phone';
@Component({
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: ` <main class="co">
    @if (cart.lines().length === 0) {
      <header class="sec-head"><h2>Tu pedido</h2></header>
      <div class="panel" style="max-width:520px;margin:auto;text-align:center">
        <p>Aún no agregaste productos.</p>
        <p>
          <a class="btn" routerLink="/catalogo">Ver catálogo</a>
          <a class="btn alt" routerLink="/cotizar">Pedir cotización</a>
        </p>
      </div>
    } @else {
      <header class="sec-head"><h2>Tu pedido</h2></header>
      <div class="co-grid">
        <div class="co-form">
          <section>
            <h3>Tus datos</h3>
            <label>Nombre completo<input [(ngModel)]="f.name" autocomplete="name" /></label>
            <label
              >Celular (WhatsApp)<input
                [(ngModel)]="f.phone"
                inputmode="tel"
                autocomplete="tel"
                placeholder="941 411 955  o  +1 831 555 1234"
              /><small>{{ phoneHint }}</small></label
            >
            <label
              >Correo (opcional)<input [(ngModel)]="f.email" type="email" autocomplete="email" /><small
                >Te enviamos el resumen y la confirmación de tu pago.</small
              ></label
            >
          </section>
          <section>
            <h3>Entrega</h3>
            <div class="opts">
              @for (o of deliveries; track o[0]) {
                <label class="opt" [class.on]="f.delivery === o[0]"
                  ><input type="radio" name="d" [value]="o[0]" [(ngModel)]="f.delivery" /><span
                    ><strong>{{ o[1] }}</strong
                    ><small>{{ o[2] }}</small></span
                  ></label
                >
              }
            </div>
            @if (f.delivery !== 'recojo') {
              <label
                >{{
                  f.delivery === 'agencia' ? 'Ciudad y agencia de envío' : 'Dirección de entrega en Arequipa'
                }}<input [(ngModel)]="f.address"
              /></label>
            }
          </section>
          <section>
            <h3>Pago</h3>
            <div class="opts">
              @for (o of methods; track o[0]) {
                <label class="opt" [class.on]="f.payment_method === o[0]"
                  ><input type="radio" name="m" [value]="o[0]" [(ngModel)]="f.payment_method" /><span
                    ><strong>{{ o[1] }}</strong
                    ><small>{{ o[2] }}</small></span
                  ></label
                >
              }
            </div>
            <label class="chk"
              ><input type="checkbox" [(ngModel)]="factura" /> Necesito factura (con RUC)</label
            >
            @if (factura) {
              <label
                >RUC (11 dígitos)<input [(ngModel)]="f.doc_number" inputmode="numeric" maxlength="11"
              /></label>
            }
            <details>
              <summary>Agregar comentarios al pedido</summary>
              <label
                >Detalles (opcional)<textarea [(ngModel)]="f.notes" rows="3" maxlength="500"></textarea>
              </label>
            </details>
          </section>
        </div>

        <aside class="co-sum">
          <h3>Resumen</h3>
          @for (l of cart.lines(); track l.p.id) {
            <div class="line">
              <img [src]="l.p.image_url" [alt]="l.p.name" width="64" height="64" />
              <div class="lt">
                <strong>{{ l.p.name }}</strong>
                <div class="qty">
                  <button type="button" aria-label="Menos" (click)="cart.setQty(l.p.id, l.qty - 1)">−</button
                  ><span>{{ l.qty }}</span
                  ><button
                    type="button"
                    aria-label="Más"
                    (click)="cart.setQty(l.p.id, l.qty + 1)"
                    [disabled]="l.qty >= l.p.stock"
                  >
                    +
                  </button>
                  <button type="button" class="rm" (click)="cart.remove(l.p.id)">Quitar</button>
                </div>
              </div>
              <span class="lp">{{ money(+(l.p.sale_price ?? l.p.price) * l.qty) }}</span>
            </div>
          }
          <dl class="tot">
            <div>
              <dt>Total</dt>
              <dd>{{ money(cart.total()) }}</dd>
            </div>
            <div class="dep">
              <dt>Adelanto ahora (50 %)</dt>
              <dd>{{ money(cart.total() / 2) }}</dd>
            </div>
            <div>
              <dt>Saldo al recibir</dt>
              <dd>{{ money(cart.total() / 2) }}</dd>
            </div>
          </dl>
          @if (error()) {
            <p role="alert" class="err">{{ error() }}</p>
          }
          <button class="btn" type="button" (click)="send()" [disabled]="busy()">Confirmar pedido</button>
          <p class="note">Todavía no pagas nada. En el siguiente paso verás cómo hacerlo.</p>
        </aside>
      </div>
    }
  </main>`,
})
export class Carrito {
  cart = inject(Cart);
  api = inject(Api);
  router = inject(Router);
  money = money;
  phoneHint = PHONE_HINT;
  deliveries = [
    ['recojo', 'Recojo en Arequipa', 'Coordinamos el punto de recojo por WhatsApp'],
    ['delivery_arequipa', 'Delivery en Arequipa', 'Te lo llevamos a tu dirección'],
    ['agencia', 'Envío a todo el Perú', 'Por agencia de transporte'],
  ];
  methods = [
    ['yape', 'Yape', 'Pagas desde tu celular'],
    ['plin', 'Plin', 'Pagas desde tu celular'],
    ['transferencia', 'Transferencia bancaria', 'Te damos los datos de la cuenta'],
  ];
  factura = false;
  f = {
    name: '',
    phone: '',
    email: '',
    delivery: 'recojo',
    address: '',
    doc_type: 'boleta',
    doc_number: '',
    payment_method: 'yape',
    notes: '',
  };
  error = signal('');
  busy = signal(false);
  send() {
    this.error.set('');
    const f = this.f;
    if (f.name.trim().length < 2) {
      this.error.set('Escribe tu nombre completo.');
      return;
    }
    const phone = normalizePhone(f.phone);
    if (!phone) {
      this.error.set(PHONE_ERROR);
      return;
    }
    if (f.delivery !== 'recojo' && !f.address.trim()) {
      this.error.set(
        f.delivery === 'agencia'
          ? 'Indica tu ciudad y la agencia de envío.'
          : 'Indica la dirección de entrega.',
      );
      return;
    }
    if (this.factura && !/^\d{11}$/.test(f.doc_number)) {
      this.error.set('El RUC debe tener 11 dígitos.');
      return;
    }
    this.busy.set(true);
    const body = {
      ...f,
      phone,
      doc_type: this.factura ? 'factura' : 'boleta',
      doc_number: this.factura ? f.doc_number : '',
      email: f.email.trim() || null,
      items: this.cart.lines().map((l) => ({ product_id: l.p.id, qty: l.qty })),
    };
    this.api.order(body).subscribe({
      next: (r) => {
        this.cart.clear();
        this.busy.set(false);
        this.router.navigate(['/pedido', r.id], { queryParams: { t: r.token } });
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(
          typeof e.error?.detail === 'string'
            ? e.error.detail
            : 'Revisa tus datos: nombre y celular son obligatorios.',
        );
      },
    });
  }
}

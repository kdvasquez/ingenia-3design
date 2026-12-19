/**
 * Checkout page. Step 1: customer details and the order summary. Step 2 (after the order is created): Yape/Plin payment instructions and the receipt upload.
 */
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, Cart, OrderResult, WHATSAPP, money } from './services';
import { PHONE_ERROR, PHONE_HINT, normalizePhone } from './phone';
type Saved = OrderResult & { name: string; method: string; email: boolean };
@Component({
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: ` <main class="co">
    @if (done(); as d) {
      <header class="sec-head">
        <h2>Pedido #{{ d.id }} recibido</h2>
        <p>Sigue estos 3 pasos para que empecemos a prepararlo.</p>
      </header>
      <ol class="steps">
        <li class="step">
          <span class="n">1</span>
          <div>
            <h3>Paga el adelanto de {{ money(d.deposit) }}</h3>
            <p>
              Es el 50 % de tu pedido ({{ money(d.total) }}). El saldo de {{ money(d.balance) }} lo pagas al
              recibir o antes del envío.
            </p>
            <p class="payinfo">{{ d.pay_info }}</p>
            @if (d.method !== 'transferencia') {
              <p>
                <button class="btn alt" type="button" (click)="copy()">
                  {{ copied() ? 'Número copiado' : 'Copiar número ' + phone }}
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
            <h3>Envíanos tu comprobante</h3>
            <p>Después de pagar, mándanos la captura. La forma más rápida es por WhatsApp:</p>
            <p>
              <a class="btn" [href]="wa(d)" target="_blank" rel="noopener">Enviar comprobante por WhatsApp</a>
            </p>
            @if (!uploaded()) {
              <p class="or">o súbela aquí:</p>
              <label class="file"
                >Captura del comprobante (JPG, PNG o WEBP)<input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  (change)="file = $any($event.target).files?.[0] ?? null"
              /></label>
              <p>
                <button class="btn alt" type="button" (click)="upload(d)" [disabled]="busy()">
                  Subir comprobante
                </button>
              </p>
            } @else {
              <p role="status"><strong>¡Comprobante recibido!</strong> Lo revisaremos pronto.</p>
            }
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
              Cuando verifiquemos tu pago te avisaremos
              @if (d.email) {
                por correo y
              }
              por WhatsApp para coordinar la entrega.
            </p>
          </div>
        </li>
      </ol>
      <p style="text-align:center"><a routerLink="/catalogo">Seguir viendo el catálogo</a></p>
    } @else if (cart.lines().length === 0) {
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
  money = money;
  phoneHint = PHONE_HINT;
  file: File | null = null;
  phone = '941 411 955';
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
  done = signal<Saved | null>(null);
  error = signal('');
  busy = signal(false);
  uploaded = signal(false);
  qr = signal(true);
  copied = signal(false);
  constructor() {
    try {
      const s = sessionStorage.getItem('ing_order');
      if (s && this.cart.lines().length === 0) this.done.set(JSON.parse(s));
    } catch {
      /* sin almacenamiento */
    }
  }
  wa(d: Saved) {
    return (
      `https://wa.me/${WHATSAPP}?text=` +
      encodeURIComponent(
        `Hola, soy ${d.name}. Pagué el adelanto de ${money(d.deposit)} de mi pedido #${d.id}. Te envío mi comprobante.`,
      )
    );
  }
  copy() {
    navigator.clipboard?.writeText(this.phone.replace(/\D/g, '')).then(
      () => {
        this.copied.set(true);
        setTimeout(() => this.copied.set(false), 2500);
      },
      () => {
        /* sin permiso */
      },
    );
  }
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
        const s: Saved = { ...r, name: f.name.trim(), method: f.payment_method, email: !!f.email.trim() };
        this.done.set(s);
        this.cart.clear();
        this.busy.set(false);
        window.scrollTo({ top: 0 });
        try {
          sessionStorage.setItem('ing_order', JSON.stringify(s));
        } catch {
          /* ok */
        }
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
  upload(d: Saved) {
    if (!this.file) {
      this.error.set('Elige primero la imagen de tu comprobante.');
      return;
    }
    this.error.set('');
    this.busy.set(true);
    this.api.voucher(d.id, d.token, this.file).subscribe({
      next: () => {
        this.uploaded.set(true);
        this.busy.set(false);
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

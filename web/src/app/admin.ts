/**
 * Owner panel at /admin: sign in with the admin key, review orders and receipts, confirm payments, read quotes and
 * messages, and manage products (admin-products.ts).
 */
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { Api, AdminContact, AdminOrder, AdminQuote, money } from './services';
import { waDigits } from './phone';
import { AdminProducts } from './admin-products';
const ESTADO: Record<string, string> = {
  pendiente: 'Esperando adelanto',
  adelanto_pagado: 'Adelanto recibido',
  pagado: 'Pagado completo',
  cancelado: 'Cancelado',
};
@Component({
  standalone: true,
  imports: [FormsModule, DatePipe, AdminProducts],
  template: ` <main style="max-width:900px">
    <header class="sec-head"><h2>Panel de pedidos</h2></header>
    @if (!ok()) {
      <div class="panel" style="max-width:420px;margin:auto">
        <label
          >Clave de administración<input type="password" [(ngModel)]="key" (keyup.enter)="load()"
        /></label>
        @if (error()) {
          <p role="alert" class="err">{{ error() }}</p>
        }
        <p><button class="btn" (click)="load()">Entrar</button></p>
      </div>
    } @else {
      <div class="adm-tabs">
        <button [class.on]="tab() === 'p'" (click)="tab.set('p')">
          Pedidos ({{ pendientes() }} por atender)</button
        ><button [class.on]="tab() === 'c'" (click)="tab.set('c')">
          Cotizaciones ({{ nuevas() }} nuevas)</button
        ><button [class.on]="tab() === 'm'" (click)="tab.set('m')">Mensajes ({{ contacts().length }})</button
        ><button [class.on]="tab() === 'x'" (click)="tab.set('x')">Productos</button
        ><button (click)="load()">Actualizar</button>
      </div>
      @if (error()) {
        <p role="alert" class="err">{{ error() }}</p>
      }
      @if (tab() === 'p') {
        @for (o of orders(); track o.id) {
          <article class="adm">
            <header>
              <strong>Pedido #{{ o.id }}</strong> · {{ o.created | date: 'dd/MM/yyyy HH:mm' }}
              <span class="st" [attr.data-s]="o.status">{{ estado[o.status] }}</span>
            </header>
            <p>
              {{ o.name }} ·
              <a [href]="'https://wa.me/' + waDigits(o.phone)" target="_blank" rel="noopener">{{
                o.phone
              }}</a>
              @if (o.email) {
                · {{ o.email }}
              }
            </p>
            <ul>
              @for (i of o.items; track i.name) {
                <li>{{ i.qty }} × {{ i.name }} ({{ money(i.unit_price) }})</li>
              }
            </ul>
            <p>
              Total <strong>{{ money(o.total) }}</strong> · Adelanto <strong>{{ money(o.deposit) }}</strong> ·
              Saldo {{ money(o.total - o.deposit) }} · {{ o.payment_method }} · {{ o.doc_type }}
              {{ o.doc_number }}
            </p>
            <p>
              Entrega: {{ o.delivery }} {{ o.address }}
              @if (o.notes) {
                <br />Notas: {{ o.notes }}
              }
            </p>
            @if (o.voucher) {
              @if (img()[o.voucher]; as u) {
                <a [href]="u" target="_blank"><img class="vimg" [src]="u" alt="Comprobante" /></a>
              } @else {
                <button class="btn alt" (click)="show(o.voucher)">Ver comprobante</button>
              }
            } @else if (o.status === 'pendiente') {
              <p style="color:var(--muted)">Aún no subió comprobante.</p>
            }
            <p><a [href]="o.link" target="_blank" rel="noopener">Ver la página del cliente</a></p>
            @if (o.status !== 'cancelado' && o.status !== 'pagado') {
              <p class="acts">
                @if (o.status === 'pendiente') {
                  <button class="btn" (click)="set(o, 'adelanto_pagado')">Confirmar adelanto</button>
                }
                <button class="btn" (click)="set(o, 'pagado')">Marcar pagado completo</button>
                <button class="btn alt" (click)="cancel(o)">Cancelar</button>
              </p>
            }
          </article>
        } @empty {
          <p>No hay pedidos todavía.</p>
        }
      } @else if (tab() === 'x') {
        <app-admin-products [key]="key" />
      } @else if (tab() === 'm') {
        @for (c of contacts(); track c.id) {
          <article class="adm">
            <header>
              <strong>Mensaje #{{ c.id }}</strong> · {{ c.created | date: 'dd/MM/yyyy HH:mm' }}
            </header>
            <p>
              {{ c.name }}
              @if (c.phone) {
                ·
                <a [href]="'https://wa.me/' + waDigits(c.phone)" target="_blank" rel="noopener">{{
                  c.phone
                }}</a>
              }
              @if (c.email) {
                · {{ c.email }}
              }
              @if (c.order_ref) {
                · Pedido {{ c.order_ref }}
              }
            </p>
            <p style="white-space:pre-wrap">{{ c.message }}</p>
          </article>
        } @empty {
          <p>No hay mensajes todavía.</p>
        }
      } @else {
        @for (q of quotes(); track q.id) {
          <article class="adm">
            <header>
              <strong>Cotización #{{ q.id }}</strong> · {{ q.created | date: 'dd/MM/yyyy HH:mm' }}
              <span class="st" [attr.data-s]="q.status">{{ q.status }}</span>
            </header>
            <p>
              {{ q.name }} ·
              <a [href]="'https://wa.me/' + waDigits(q.phone)" target="_blank" rel="noopener">{{
                q.phone
              }}</a>
              @if (q.email) {
                · {{ q.email }}
              }
            </p>
            <p style="white-space:pre-wrap">{{ q.description }}</p>
            <div class="vimgs">
              @for (f of q.files; track f) {
                @if (img()[f]; as u) {
                  <a [href]="u" target="_blank"><img class="vimg" [src]="u" alt="Referencia" /></a>
                } @else {
                  <button class="btn alt" (click)="show(f)">Ver imagen</button>
                }
              }
            </div>
            @if (q.status === 'nueva') {
              <p><button class="btn" (click)="done(q)">Marcar respondida</button></p>
            }
          </article>
        } @empty {
          <p>No hay cotizaciones todavía.</p>
        }
      }
    }
  </main>`,
})
export class Admin {
  api = inject(Api);
  money = money;
  estado = ESTADO;
  key = '';
  ok = signal(false);
  error = signal('');
  tab = signal<'p' | 'c' | 'm' | 'x'>('p');
  contacts = signal<AdminContact[]>([]);
  orders = signal<AdminOrder[]>([]);
  quotes = signal<AdminQuote[]>([]);
  img = signal<Record<string, string>>({});
  pendientes = () => this.orders().filter((o) => o.status === 'pendiente').length;
  nuevas = () => this.quotes().filter((q) => q.status === 'nueva').length;
  waDigits = waDigits;
  constructor() {
    try {
      const k = sessionStorage.getItem('ak');
      if (k) {
        this.key = k;
        this.load();
      }
    } catch {
      /* sin almacenamiento */
    }
  }
  load() {
    this.error.set('');
    this.api.adminOrders(this.key).subscribe({
      next: (o) => {
        this.orders.set(o);
        this.ok.set(true);
        try {
          sessionStorage.setItem('ak', this.key);
        } catch {
          /* ok */
        }
      },
      error: (e) => {
        this.ok.set(false);
        this.error.set(e.status === 401 ? 'Clave incorrecta.' : 'No se pudo conectar con el servidor.');
      },
    });
    this.api.adminContacts(this.key).subscribe({
      next: (c) => this.contacts.set(c),
      error: () => {
        /* ya se muestra arriba */
      },
    });
    this.api.adminQuotes(this.key).subscribe({
      next: (q) => this.quotes.set(q),
      error: () => {
        /* el error ya se muestra arriba */
      },
    });
  }
  show(name: string) {
    this.api
      .adminFile(this.key, name)
      .subscribe((b) => this.img.update((m) => ({ ...m, [name]: URL.createObjectURL(b) })));
  }
  set(o: AdminOrder, status: string) {
    if (
      !confirm(
        status === 'adelanto_pagado'
          ? `¿Confirmar el adelanto del pedido #${o.id}? Se le enviará un correo al cliente.`
          : `¿Marcar el pedido #${o.id} como pagado completo?`,
      )
    )
      return;
    this.api.setOrder(this.key, o.id, status).subscribe({
      next: () => this.load(),
      error: (e) => this.error.set(e.error?.detail ?? 'No se pudo actualizar.'),
    });
  }
  cancel(o: AdminOrder) {
    if (confirm(`¿Cancelar el pedido #${o.id}? El stock se devuelve y no se puede reactivar.`))
      this.api.setOrder(this.key, o.id, 'cancelado').subscribe({
        next: () => this.load(),
        error: (e) => this.error.set(e.error?.detail ?? 'No se pudo cancelar.'),
      });
  }
  done(q: AdminQuote) {
    this.api.setQuote(this.key, q.id, 'respondida').subscribe(() => this.load());
  }
}

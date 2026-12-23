/**
 * "Productos" tab of the owner panel: change prices, offers, stock and text, hide products, add new ones with a
 * photo from the phone. Used inside admin.ts, which passes the admin key in.
 */
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminProduct, Api, CATEGORIES, money } from './services';
interface Draft {
  id: number | null;
  name: string;
  category: string;
  description: string;
  price: number | null;
  sale_price: number | null;
  stock: number;
  featured: boolean;
  active: boolean;
}
const EMPTY: Draft = {
  id: null,
  name: '',
  category: 'decoracion',
  description: '',
  price: null,
  sale_price: null,
  stock: 1,
  featured: false,
  active: true,
};
@Component({
  selector: 'app-admin-products',
  standalone: true,
  imports: [FormsModule],
  template: `
    @if (draft(); as d) {
      <article class="adm prod-form">
        <header>
          <strong>{{ d.id ? 'Editar producto' : 'Nuevo producto' }}</strong>
        </header>
        <label>Nombre<input [(ngModel)]="d.name" maxlength="120" /></label>
        <label
          >Categoría<select [(ngModel)]="d.category">
            @for (c of categories; track c[0]) {
              <option [value]="c[0]">{{ c[1] }}</option>
            }
          </select></label
        >
        <label
          >Descripción (opcional)<textarea [(ngModel)]="d.description" rows="3" maxlength="400"></textarea>
        </label>
        <div class="row3">
          <label>Precio (S/)<input type="number" min="0.1" step="0.1" [(ngModel)]="d.price" /></label>
          <label
            >Precio de oferta (opcional)<input type="number" min="0.1" step="0.1" [(ngModel)]="d.sale_price"
          /></label>
          <label>Stock<input type="number" min="0" step="1" [(ngModel)]="d.stock" /></label>
        </div>
        <label class="chk"
          ><input type="checkbox" [(ngModel)]="d.featured" /> Destacado en la página de inicio</label
        >
        <label class="chk"><input type="checkbox" [(ngModel)]="d.active" /> Visible en la tienda</label>
        <label class="file"
          >Foto {{ d.id ? '(solo si quieres cambiarla)' : '' }} · JPG, PNG o WEBP; se ajusta sola<input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            (change)="photo = $any($event.target).files?.[0] ?? null"
        /></label>
        @if (error()) {
          <p role="alert" class="err">{{ error() }}</p>
        }
        <p class="acts">
          <button class="btn" type="button" (click)="save(d)" [disabled]="busy()">
            {{ busy() ? 'Guardando…' : 'Guardar' }}
          </button>
          <button class="btn alt" type="button" (click)="draft.set(null)" [disabled]="busy()">
            Cancelar
          </button>
        </p>
      </article>
    } @else {
      <p class="acts">
        <button class="btn" type="button" (click)="edit(null)">+ Nuevo producto</button>
        <input
          class="search"
          type="search"
          placeholder="Buscar producto"
          [(ngModel)]="q"
          (ngModelChange)="query.set($event)"
        />
      </p>
      @if (notice()) {
        <p role="status" class="ok">{{ notice() }}</p>
      }
      @if (error()) {
        <p role="alert" class="err">{{ error() }}</p>
      }
      @for (p of shown(); track p.id) {
        <article class="adm prod-row" [class.off]="!p.active">
          @if (p.image_url) {
            <img [src]="p.image_url" [alt]="p.name" width="72" height="72" loading="lazy" />
          } @else {
            <span class="noimg">Sin foto</span>
          }
          <div>
            <strong>{{ p.name }}</strong>
            <small>{{ cat(p.category) }}</small>
            <p>
              @if (p.sale_price) {
                <s>{{ money(p.price) }}</s> <strong>{{ money(p.sale_price) }}</strong>
              } @else {
                {{ money(p.price) }}
              }
              · Stock {{ p.stock }}
              @if (p.featured) {
                · Destacado
              }
              @if (!p.active) {
                · <em>Oculto</em>
              }
            </p>
          </div>
          <p class="acts">
            <button class="btn alt" type="button" (click)="edit(p)">Editar</button>
            <button class="btn alt" type="button" (click)="toggle(p)">
              {{ p.active ? 'Ocultar' : 'Mostrar' }}
            </button>
          </p>
        </article>
      } @empty {
        <p>No hay productos{{ q ? ' con ese nombre' : '' }}.</p>
      }
    }
  `,
})
export class AdminProducts implements OnInit {
  api = inject(Api);
  key = input.required<string>();
  money = money;
  categories = Object.entries(CATEGORIES);
  products = signal<AdminProduct[]>([]);
  draft = signal<Draft | null>(null);
  error = signal('');
  notice = signal('');
  busy = signal(false);
  q = '';
  query = signal('');
  photo: File | null = null;
  shown = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.products().filter((p) => !q || p.name.toLowerCase().includes(q));
  });
  ngOnInit() {
    this.load();
  }
  cat(c: string) {
    return CATEGORIES[c] ?? c;
  }
  load() {
    this.api.adminProducts(this.key()).subscribe({
      next: (list) => this.products.set(list),
      error: () => this.error.set('No se pudieron cargar los productos.'),
    });
  }
  edit(p: AdminProduct | null) {
    this.error.set('');
    this.notice.set('');
    this.photo = null;
    this.draft.set(
      p
        ? {
            id: p.id,
            name: p.name,
            category: p.category,
            description: p.description,
            price: +p.price,
            sale_price: p.sale_price === null ? null : +p.sale_price,
            stock: p.stock,
            featured: p.featured,
            active: p.active,
          }
        : { ...EMPTY },
    );
    window.scrollTo({ top: 0 });
  }
  save(d: Draft) {
    this.error.set('');
    if (d.name.trim().length < 2) return this.error.set('Escribe el nombre del producto.');
    if (!d.price || d.price <= 0) return this.error.set('Escribe el precio.');
    const sale = d.sale_price ? +d.sale_price : null;
    if (sale !== null && sale >= +d.price)
      return this.error.set('El precio de oferta debe ser menor que el normal.');
    if (!Number.isInteger(+d.stock) || +d.stock < 0)
      return this.error.set('El stock debe ser un número entero.');
    if (!d.id && !this.photo) return this.error.set('Elige una foto para el producto nuevo.');
    const body = {
      name: d.name.trim(),
      category: d.category,
      description: d.description.trim(),
      price: +d.price,
      stock: +d.stock,
      featured: d.featured,
      active: d.active,
      ...(sale === null ? (d.id ? { clear_sale_price: true } : {}) : { sale_price: sale }),
    };
    this.busy.set(true);
    const req = d.id
      ? this.api.updateProduct(this.key(), d.id, body)
      : this.api.createProduct(this.key(), body);
    req.subscribe({
      next: (p) => {
        if (!this.photo) return this.done(`Guardado: ${p.name}.`);
        this.api.productPhoto(this.key(), p.id, this.photo).subscribe({
          next: () => this.done(`Guardado con foto: ${p.name}.`),
          error: (e) => {
            this.busy.set(false);
            this.draft.set({ ...d, id: p.id }); // the product exists now; only the photo needs another try
            this.error.set(this.detail(e, 'Se guardó el producto, pero no la foto. Prueba con otra foto.'));
          },
        });
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(this.detail(e, 'No se pudo guardar.'));
      },
    });
  }
  toggle(p: AdminProduct) {
    this.api.updateProduct(this.key(), p.id, { active: !p.active }).subscribe({
      next: (u) => {
        this.products.update((list) => list.map((x) => (x.id === u.id ? u : x)));
        this.notice.set(u.active ? `${u.name} vuelve a estar en la tienda.` : `${u.name} quedó oculto.`);
      },
      error: (e) => this.error.set(this.detail(e, 'No se pudo cambiar.')),
    });
  }
  private done(message: string) {
    this.busy.set(false);
    this.draft.set(null);
    this.photo = null;
    this.notice.set(message);
    this.load();
  }
  private detail(e: { error?: { detail?: unknown } }, fallback: string) {
    return typeof e.error?.detail === 'string' ? e.error.detail : fallback;
  }
}

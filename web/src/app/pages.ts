/**
 * Public pages: Home, Catalogo (products, filters, photo viewer), Nosotros, Testimonios and Contacto.
 */
import { Component, ElementRef, inject, signal, computed, viewChild, HostListener } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { Api, Product, CATEGORIES, WHATSAPP, EMAIL, money } from './services';
import { AddToCart, Reveal, Social } from './ui';
import { PHONE_ERROR, PHONE_HINT, normalizePhone } from './phone';

// Foto representativa de cada categoría (archivos de /public/productos)
const CATEGORY_PHOTO: Record<string, string> = {
  coleccionables: 'eevee-tejido',
  decoracion: 'portatodo-stitch',
  personalizados: 'pared-japones',
  doglover: 'perros-cocker',
  articulados: 'dragon-dorado',
  fidget: 'huevos-dragon',
};
const price = (p: Product) => Number(p.sale_price ?? p.price);
const pct = (p: Product) => Math.round((1 - Number(p.sale_price) / Number(p.price)) * 100);

@Component({
  standalone: true,
  imports: [RouterLink, Reveal, Social],
  template: ` <section class="hero">
      <div class="layers" aria-hidden="true"></div>
      <div class="hero-grid">
        <div class="hero-in">
          <p class="eyebrow up" style="--d:.1s">Impresión 3D en Arequipa</p>
          <h1 class="up" style="--d:.25s">Diseña tu espacio, crea tu mundo.</h1>
          <p class="lead up" style="--d:.45s">
            Figuras, adornos y regalos impresos en 3D. Elige del catálogo o cuéntanos tu idea y la hacemos.
          </p>
          <div class="cta up" style="--d:.65s">
            <a class="btn lite" routerLink="/catalogo">Ver catálogo</a
            ><a class="btn ghost" routerLink="/ofertas">Ver ofertas</a>
          </div>
          <p
            class="ticker up"
            style="--d:.9s"
            aria-label="Impresión 3D hecha en Arequipa. Productos personalizados. Pedidos por WhatsApp. Yape, Plin o transferencia."
          >
            @for (t of ticks; track t) {
              <span [style.--k]="$index">{{ t }}</span>
            }
          </p>
        </div>
        <div class="vase-wrap" aria-hidden="true">
          <svg class="vase" viewBox="0 0 400 480" role="img" aria-label="Jarrón impreso en 3D">
            <defs>
              <linearGradient id="vb" x1="0" x2="1">
                <stop offset="0" stop-color="#03262b" />
                <stop offset=".22" stop-color="#0d5560" />
                <stop offset=".4" stop-color="#2a8793" />
                <stop offset=".55" stop-color="#14646f" />
                <stop offset=".85" stop-color="#06353c" />
                <stop offset="1" stop-color="#021c20" />
              </linearGradient>
              <linearGradient id="vh" x1="0" x2="1">
                <stop offset="0" stop-color="#fff" stop-opacity="0" />
                <stop offset=".5" stop-color="#fff" stop-opacity=".28" />
                <stop offset="1" stop-color="#fff" stop-opacity="0" />
              </linearGradient>
              <radialGradient id="vg" cx=".5" cy=".5" r=".5">
                <stop offset="0" stop-color="#f0b94a" stop-opacity=".45" />
                <stop offset="1" stop-color="#f0b94a" stop-opacity="0" />
              </radialGradient>
              <radialGradient id="vs" cx=".5" cy=".5" r=".5">
                <stop offset="0" stop-color="#000" stop-opacity=".55" />
                <stop offset="1" stop-color="#000" stop-opacity="0" />
              </radialGradient>
              <clipPath id="lc"><circle r="37" /></clipPath>
              <clipPath id="vr"><rect class="vreveal" x="60" y="40" width="280" height="410" /></clipPath>
              <clipPath id="vc">
                <path
                  id="vp"
                  d="M150 72 C150 112 120 142 105 202 C85 272 100 362 150 402 C165 414 175 422 175 432 L225 432 C225 422 235 414 250 402 C300 362 315 272 295 202 C280 142 250 112 250 72 Z"
                />
              </clipPath>
            </defs>
            <circle cx="200" cy="250" r="210" fill="url(#vg)" />
            <ellipse cx="200" cy="448" rx="120" ry="16" fill="url(#vs)" />
            <g class="orbit">
              <ellipse
                cx="200"
                cy="262"
                rx="165"
                ry="46"
                fill="none"
                stroke="#e3c3a0"
                stroke-opacity=".35"
                stroke-dasharray="2 10"
                stroke-linecap="round"
                stroke-width="2.4"
              />
            </g>
            <g class="olg">
              @if (still) {
                <g transform="translate(62 318)">
                  <circle r="40" fill="#06353c" stroke="#e3c3a0" stroke-width="3" />
                  <image href="/logo.png" x="-37" y="-37" width="74" height="74" clip-path="url(#lc)" />
                </g>
              } @else {
                <g>
                  <circle r="40" fill="#06353c" stroke="#e3c3a0" stroke-width="3" />
                  <image href="/logo.png" x="-37" y="-37" width="74" height="74" clip-path="url(#lc)" />
                  <animateMotion
                    dur="18s"
                    repeatCount="indefinite"
                    path="M35 262 A165 46 0 1 1 365 262 A165 46 0 1 1 35 262"
                  />
                  <animateTransform
                    attributeName="transform"
                    type="scale"
                    additive="sum"
                    dur="18s"
                    repeatCount="indefinite"
                    values="1;.7;1;1.25;1"
                    keyTimes="0;.25;.5;.75;1"
                  />
                  <animate
                    attributeName="opacity"
                    dur="18s"
                    repeatCount="indefinite"
                    calcMode="discrete"
                    values="1;0;1"
                    keyTimes="0;.5;1"
                  />
                </g>
              }
            </g>
            <g clip-path="url(#vr)">
              <g class="vase-body">
                <rect x="80" y="60" width="240" height="380" fill="url(#vb)" clip-path="url(#vc)" />
                <g clip-path="url(#vc)" fill="none" stroke="#021c20" stroke-opacity=".28" stroke-width="1.2">
                  @for (y of layers; track y) {
                    <path [attr.d]="'M80 ' + y + ' Q200 ' + (y + 11) + ' 320 ' + y" />
                  }
                </g>
                <g clip-path="url(#vc)"><rect x="128" y="70" width="34" height="360" fill="url(#vh)" /></g>
                <ellipse cx="200" cy="72" rx="50" ry="12" fill="#021c20" />
                <ellipse cx="200" cy="72" rx="50" ry="12" fill="none" stroke="#e3c3a0" stroke-width="2.5" />
                <ellipse cx="200" cy="75" rx="40" ry="8" fill="#010f11" />
              </g>
            </g>
            <g class="olg">
              @if (still) {
                <g transform="translate(62 318)">
                  <circle r="40" fill="#06353c" stroke="#e3c3a0" stroke-width="3" />
                  <image href="/logo.png" x="-37" y="-37" width="74" height="74" clip-path="url(#lc)" />
                </g>
              } @else {
                <g>
                  <circle r="40" fill="#06353c" stroke="#e3c3a0" stroke-width="3" />
                  <image href="/logo.png" x="-37" y="-37" width="74" height="74" clip-path="url(#lc)" />
                  <animateMotion
                    dur="18s"
                    repeatCount="indefinite"
                    path="M35 262 A165 46 0 1 1 365 262 A165 46 0 1 1 35 262"
                  />
                  <animateTransform
                    attributeName="transform"
                    type="scale"
                    additive="sum"
                    dur="18s"
                    repeatCount="indefinite"
                    values="1;.7;1;1.25;1"
                    keyTimes="0;.25;.5;.75;1"
                  />
                  <animate
                    attributeName="opacity"
                    dur="18s"
                    repeatCount="indefinite"
                    calcMode="discrete"
                    values="0;1;0"
                    keyTimes="0;.5;1"
                  />
                </g>
              }
            </g>
            <rect class="scan" x="90" y="60" width="220" height="3" rx="1.5" fill="#f0b94a" />
          </svg>
        </div>
      </div>
    </section>

    <section class="welcome" reveal>
      <h2>Bienvenido a Ingenia 3Design</h2>
      <p>
        Somos un emprendimiento de Arequipa que imprime en 3D figuras coleccionables, adornos para la casa,
        juguetes sensoriales y regalos personalizados. Si no ves lo que buscas, mándanos tu idea y te
        cotizamos.
      </p>
    </section>

    <section class="mosaic" aria-label="Compra por categoría">
      @for (k of tiles; track k) {
        <a
          reveal
          [style.--d]="$index * 0.08 + 's'"
          [class]="'m m-' + k"
          routerLink="/catalogo"
          [queryParams]="{ cat: k }"
          ><img [src]="photo(k)" [alt]="label(k)" loading="lazy" /><span class="shopbtn"
            >Comprar {{ short[k] }}</span
          ></a
        >
      }
    </section>

    <div class="band">
      <main class="wide">
        <header class="sec-head" reveal><h2>Todas nuestras colecciones</h2></header>
        <div class="slider" reveal>
          <button class="arrow" type="button" aria-label="Anterior" (click)="slide(-1)">‹</button>
          <div class="track" #track tabindex="0" aria-label="Colecciones" (scroll)="settle()">
            @for (c of looped(); track $index) {
              <a
                class="coll"
                [routerLink]="c.link"
                [queryParams]="c.q"
                [attr.aria-hidden]="c.clone ? 'true' : null"
                [attr.tabindex]="c.clone ? -1 : null"
                ><span class="cimg"
                  ><img [src]="c.photo" [alt]="c.name" loading="lazy" width="300" height="300" /></span
                ><strong>{{ c.name }}</strong
                ><small>{{ c.n }} productos</small></a
              >
            }
          </div>
          <button class="arrow" type="button" aria-label="Siguiente" (click)="slide(1)">›</button>
        </div>
      </main>
    </div>

    <section class="how" reveal>
      <div class="how-in">
        <h2>Cómo pedir</h2>
        <ol>
          <li>
            <b>1</b>
            <h3>Elige o cuéntanos tu idea</h3>
            <p>Agrega productos del catálogo a tu pedido, o envía tu imagen de referencia en Cotizar.</p>
          </li>
          <li>
            <b>2</b>
            <h3>Paga el adelanto del 50 %</h3>
            <p>Por Yape, Plin o transferencia. Después sube la captura de tu comprobante.</p>
          </li>
          <li>
            <b>3</b>
            <h3>Recibe tu pedido</h3>
            <p>Te avisamos cuando confirmemos tu adelanto y coordinamos el envío a todo el Perú.</p>
          </li>
        </ol>
        <div class="cta">
          <a class="btn lite" routerLink="/catalogo">Ver catálogo</a
          ><a class="btn ghost" routerLink="/cotizar">Pedir cotización</a>
        </div>
      </div>
    </section>

    <section class="visit" reveal>
      <h2>¿Tienes una idea?</h2>
      <p>
        Escríbenos por WhatsApp, Facebook, Instagram, TikTok o al correo. Atendemos pedidos y cotizaciones.
      </p>
      <div class="cta">
        <a class="btn" [href]="'https://wa.me/' + wa">Escríbenos por WhatsApp</a
        ><a class="btn alt" routerLink="/cotizar">Pedir cotización</a>
      </div>
      <app-social [big]="true" class="visit-soc" />
    </section>`,
})
export class Home {
  api = inject(Api);
  money = money;
  pct = pct;
  wa = WHATSAPP;
  cats = Object.entries(CATEGORIES);
  all = signal<Product[]>([]);
  tiles = ['coleccionables', 'decoracion', 'personalizados', 'articulados', 'doglover', 'fidget'];
  count = (c: string) => this.all().filter((p) => p.category === c).length;
  short: Record<string, string> = {
    coleccionables: 'Coleccionables',
    decoracion: 'Decoración',
    personalizados: 'Personalizados',
    doglover: 'Dog Lover',
    articulados: 'Articulados',
    fidget: 'Fidget',
  };
  track = viewChild<ElementRef<HTMLElement>>('track');
  colls = computed(() => [
    {
      name: 'Todos los productos',
      n: this.all().length,
      link: '/catalogo',
      q: {},
      photo: '/productos/jarron-hoja.jpg',
    },
    {
      name: 'Ofertas',
      n: this.all().filter((p) => p.sale_price).length,
      link: '/ofertas',
      q: {},
      photo: '/productos/dino-esqueleto-naranja.jpg',
    },
    ...this.cats.map((c) => ({
      name: c[1],
      n: this.count(c[0]),
      link: '/catalogo',
      q: { cat: c[0] },
      photo: this.photo(c[0]),
    })),
  ]);
  looped = computed(() => {
    const l = this.colls();
    return [...l, ...l, ...l].map((c, i) => ({ ...c, clone: i < l.length || i >= 2 * l.length }));
  });
  private timer: ReturnType<typeof setTimeout> | undefined;
  private ready = false;
  /** Largo de un juego completo de colecciones (el carrusel tiene 3 copias para girar sin fin). */
  private span() {
    const t = this.track()?.nativeElement,
      n = this.colls().length;
    const kids = t?.children;
    return t && kids && kids.length >= 2 * n
      ? (kids[n] as HTMLElement).offsetLeft - (kids[0] as HTMLElement).offsetLeft
      : 0;
  }
  settle() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      const t = this.track()?.nativeElement,
        w = this.span();
      if (!t || !w) return;
      const x = t.scrollLeft;
      if (x < w * 0.5) t.scrollLeft = x + w;
      else if (x >= w * 1.5) t.scrollLeft = x - w;
    }, 140);
  }
  slide(d: number) {
    const t = this.track()?.nativeElement;
    if (t) t.scrollBy({ left: d * t.clientWidth * 0.8, behavior: 'smooth' });
  }
  ticks = [
    'Impresión 3D hecha en Arequipa',
    'Productos personalizados',
    'Pedidos por WhatsApp',
    'Yape, Plin o transferencia',
  ];
  still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  layers = Array.from({ length: 36 }, (_, i) => 84 + i * 9.6);
  photo = (c: string) => `/productos/${CATEGORY_PHOTO[c]}.jpg`;
  label = (c: string) => CATEGORIES[c] ?? c;
  constructor() {
    this.api.products({}).subscribe((r) => {
      this.all.set(r);
      const start = () => {
        const t = this.track()?.nativeElement,
          w = this.span();
        if (t && w) {
          t.style.scrollBehavior = 'auto';
          t.scrollLeft = w;
          this.ready = true;
        } else if (!this.ready) setTimeout(start, 80);
      };
      setTimeout(start, 60);
    });
  }
}

@Component({
  standalone: true,
  imports: [RouterLink, AddToCart],
  template: ` <main class="wide">
      <header class="cat-head">
        <h2>{{ offers ? 'Ofertas' : 'Catálogo' }}</h2>
        <p class="count">{{ tally() }}</p>
      </header>
      <div class="toolbar">
        <button class="ftoggle" type="button" (click)="fopen.set(!fopen())" [attr.aria-expanded]="fopen()">
          Filtrar
        </button>
        <label class="sort"
          >Ordenar por
          <select (change)="sort.set($any($event.target).value); page.set(1)">
            <option value="name">Nombre, A-Z</option>
            <option value="price-asc">Precio, menor a mayor</option>
            <option value="price-desc">Precio, mayor a menor</option>
          </select></label
        >
      </div>
      <div class="cat-layout">
        <aside class="filters" [class.open]="fopen()" aria-label="Filtros">
          @if (!offers) {
            <section>
              <h3>Categoría</h3>
              <ul>
                <li>
                  <a routerLink="/catalogo" [class.on]="!cat()"
                    >Todas <small>({{ all().length }})</small></a
                  >
                </li>
                @for (c of cats; track c[0]) {
                  <li>
                    <a [routerLink]="['/catalogo']" [queryParams]="{ cat: c[0] }" [class.on]="cat() === c[0]"
                      >{{ c[1] }} <small>({{ count(c[0]) }})</small></a
                    >
                  </li>
                }
              </ul>
            </section>
          }
          <section>
            <h3>Agotados</h3>
            <div class="seg">
              <button type="button" [class.on]="showOut()" (click)="showOut.set(true); page.set(1)">
                Mostrar</button
              ><button type="button" [class.on]="!showOut()" (click)="showOut.set(false); page.set(1)">
                Ocultar
              </button>
            </div>
          </section>
          <section>
            <h3>Precio (S/)</h3>
            <div class="range">
              <input
                type="number"
                min="0"
                inputmode="numeric"
                placeholder="Mín."
                aria-label="Precio mínimo"
                (input)="min.set(num($any($event.target).value)); page.set(1)"
              /><input
                type="number"
                min="0"
                inputmode="numeric"
                placeholder="Máx."
                aria-label="Precio máximo"
                (input)="max.set(num($any($event.target).value)); page.set(1)"
              />
            </div>
          </section>
        </aside>
        <div>
          @if (filtered().length === 0) {
            <p class="empty">No hay productos con estos filtros. Prueba con otra categoría o precio.</p>
          }
          <div class="pgrid three">
            @for (p of paged(); track p.id) {
              <article class="prod">
                <button
                  type="button"
                  class="pimg zoomable"
                  (click)="open($index + start())"
                  [attr.aria-label]="'Ver ' + p.name + ' en grande'"
                >
                  @if (p.image_url) {
                    <img [src]="p.image_url" [alt]="p.name" loading="lazy" width="450" height="450" />
                  }
                  @if (p.stock === 0) {
                    <span class="badge out">Agotado</span>
                  } @else if (p.sale_price) {
                    <span class="badge">-{{ pct(p) }}%</span>
                  }
                </button>
                <div class="ptxt">
                  <span class="pcat">{{ label(p.category) }}</span>
                  <h3>{{ p.name }}</h3>
                  <p class="pprice">
                    {{ money(p.sale_price ?? p.price) }}
                    @if (p.sale_price) {
                      <span class="old">{{ money(p.price) }}</span>
                    }
                  </p>
                  <app-add-to-cart [product]="p" />
                </div>
              </article>
            }
          </div>
          @if (pages() > 1) {
            <nav class="pager" aria-label="Paginación">
              <button type="button" (click)="go(page() - 1)" [disabled]="page() === 1">‹ Anterior</button>
              @for (n of nums(); track n) {
                <button
                  type="button"
                  [class.on]="n === page()"
                  [attr.aria-current]="n === page() ? 'page' : null"
                  (click)="go(n)"
                >
                  {{ n }}
                </button>
              }
              <button type="button" (click)="go(page() + 1)" [disabled]="page() === pages()">
                Siguiente ›
              </button>
            </nav>
          }
        </div>
      </div>
    </main>
    @if (zoomed(); as z) {
      <div class="lb" role="dialog" aria-modal="true" [attr.aria-label]="z.name" (click)="close()">
        <button class="lb-x" type="button" aria-label="Cerrar" (click)="close()">×</button>
        <button
          class="lb-n prev"
          type="button"
          aria-label="Anterior"
          (click)="step(-1); $event.stopPropagation()"
        >
          ‹
        </button>
        <figure (click)="$event.stopPropagation()">
          <img [src]="z.image_url" [alt]="z.name" />
          <figcaption>
            <strong>{{ z.name }}</strong><span
              >{{ money(z.sale_price ?? z.price) }}
              @if (z.sale_price) {
                <s>{{ money(z.price) }}</s>
              }
            </span>
            <app-add-to-cart [product]="z" [big]="true" [dark]="true" />
          </figcaption>
        </figure>
        <button
          class="lb-n next"
          type="button"
          aria-label="Siguiente"
          (click)="step(1); $event.stopPropagation()"
        >
          ›
        </button>
      </div>
    }`,
})
export class Catalogo {
  api = inject(Api);
  route = inject(ActivatedRoute);
  money = money;
  pct = pct;
  cats = Object.entries(CATEGORIES);
  offers = !!this.route.snapshot.data['offers'];
  all = signal<Product[]>([]);
  cat = signal<string | null>(null);
  sort = signal('name');
  showOut = signal(true);
  min = signal<number | null>(null);
  max = signal<number | null>(null);
  fopen = signal(false);
  filtered = computed(() => {
    let r = this.all();
    const c = this.cat(),
      mn = this.min(),
      mx = this.max();
    if (c) r = r.filter((p) => p.category === c);
    if (!this.showOut()) r = r.filter((p) => p.stock > 0);
    if (mn !== null) r = r.filter((p) => price(p) >= mn);
    if (mx !== null) r = r.filter((p) => price(p) <= mx);
    const s = this.sort();
    return [...r].sort(
      s === 'price-asc'
        ? (a, b) => price(a) - price(b)
        : s === 'price-desc'
          ? (a, b) => price(b) - price(a)
          : (a, b) => a.name.localeCompare(b.name, 'es'),
    );
  });
  readonly SIZE = 50;
  page = signal(1);
  pages = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.SIZE)));
  start = computed(() => (Math.min(this.page(), this.pages()) - 1) * this.SIZE);
  paged = computed(() => this.filtered().slice(this.start(), this.start() + this.SIZE));
  nums = computed(() => Array.from({ length: this.pages() }, (_, i) => i + 1));
  tally = computed(() => {
    const t = this.filtered().length;
    if (!t) return '0 productos';
    const a = this.start() + 1,
      b = this.start() + this.paged().length;
    return (
      `Mostrando ${a}–${b} de ${t} productos` +
      (this.pages() > 1 ? ` · Página ${this.page()} de ${this.pages()}` : '')
    );
  });
  go(n: number) {
    this.page.set(Math.min(Math.max(1, n), this.pages()));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  zi = signal<number | null>(null);
  zoomed = computed(() => {
    const i = this.zi();
    return i === null ? null : (this.filtered()[i] ?? null);
  });
  open(i: number) {
    this.zi.set(i);
  }
  close() {
    this.zi.set(null);
  }
  step(d: number) {
    const n = this.filtered().length,
      i = this.zi();
    if (i !== null && n) this.zi.set((i + d + n) % n);
  }
  @HostListener('document:keydown', ['$event']) key(e: KeyboardEvent) {
    if (this.zi() === null) return;
    if (e.key === 'Escape') this.close();
    else if (e.key === 'ArrowLeft') this.step(-1);
    else if (e.key === 'ArrowRight') this.step(1);
  }
  count = (c: string) => this.all().filter((p) => p.category === c).length;
  label = (c: string) => CATEGORIES[c] ?? c;
  num = (v: string) => (v === '' || isNaN(Number(v)) ? null : Number(v));
  constructor() {
    this.route.queryParamMap.subscribe((q) => {
      this.cat.set(q.get('cat'));
      this.page.set(1);
    });
    this.api.products({ offers: this.offers }).subscribe((r) => this.all.set(r));
  }
}

@Component({
  standalone: true,
  imports: [RouterLink],
  template: `<main class="about">
    <header class="sec-head">
      <h2>Sobre nosotros</h2>
      <p>Somos de Arequipa y creamos objetos únicos con impresión 3D.</p>
    </header>
    @if (photo()) {
      <figure class="proc">
        <img src="/proceso.jpg" alt="Así trabajamos en Ingenia 3Design" (error)="photo.set(false)" />
      </figure>
    }
    <p class="lead">
      Ingenia 3Design nació de las ganas de crear algo diferente. Convertimos ideas en piezas hechas para cada
      persona: dragones articulados, juguetes sensoriales, figuras coleccionables y adornos para el hogar.
    </p>
    <div class="about-cols">
      <section class="panel">
        <h3>Nuestra visión</h3>
        <p>
          Impulsar en Arequipa la cultura del diseño y la impresión 3D, con productos sostenibles y soluciones
          de diseño para problemas técnicos y empresariales.
        </p>
      </section>
      <section class="panel">
        <h3>Por qué elegirnos</h3>
        <ul class="ticks">
          <li>Productos personalizados, únicos y exclusivos</li>
          <li>Materiales durables y ecoamigables</li>
          <li>Temáticas para cada edad</li>
        </ul>
      </section>
    </div>
    <p style="text-align:center"><a class="btn" routerLink="/cotizar">Pide tu diseño</a></p>
  </main>`,
})
export class Nosotros {
  photo = signal(true);
}

@Component({
  standalone: true,
  template: `<main>
    <header class="sec-head"><h2>Lo que dicen nuestros clientes</h2></header>
    <div class="tgrid">
      @for (t of ts; track t.n) {
        <blockquote class="tcard" reveal>
          <p>“{{ t.q }}”</p>
          <footer>
            <span class="av" aria-hidden="true">{{ t.n[0] }}</span><span
              ><strong>{{ t.n }}</strong
              ><small>{{ t.w }}</small></span
            >
          </footer>
        </blockquote>
      }
    </div>
  </main>`,
  imports: [Reveal],
})
// Opiniones de ejemplo (personas ficticias): reemplazar por reseñas reales cuando las tengas.
export class Testimonios {
  ts = [
    {
      n: 'Lucía Paredes',
      w: 'Arequipa · Funko de su mascota',
      q: 'Pedí un funko de mi perrita y quedó igualito. Me lo enviaron bien embalado y mi familia no podía creerlo.',
    },
    {
      n: 'Diego Mamani',
      w: 'Cusco · Dragón articulado',
      q: 'El dragón articulado es mucho más resistente de lo que esperaba. Mi hijo lo usa todos los días y sigue como nuevo.',
    },
    {
      n: 'Valeria Quispe',
      w: 'Lima · Adorno de pared',
      q: 'Muy buena atención por WhatsApp, me ayudaron a elegir el diseño y llegó antes de lo prometido.',
    },
  ];
}

@Component({
  standalone: true,
  imports: [RouterLink, Social, FormsModule],
  template: ` <main class="contact">
    <header class="sec-head">
      <h2>¡Contáctanos!</h2>
      <p>
        ¿Tienes preguntas sobre un producto, un pedido o una idea que quieres hacer realidad? Escríbenos y te
        respondemos lo antes posible.
      </p>
    </header>
    <div class="contact-cols">
      <section class="c-info">
        <h3>Escríbenos directamente</h3>
        <ul class="c-list">
          <li>
            <span>WhatsApp</span
            ><a [href]="'https://wa.me/' + wa" target="_blank" rel="noopener">941 411 955</a>
          </li>
          <li>
            <span>Correo</span><a [href]="'mailto:' + mail">{{ mail }}</a>
          </li>
          <li><span>Cotizaciones</span><a routerLink="/cotizar">Envía tu imagen de referencia</a></li>
        </ul>
        <h3>Síguenos</h3>
        <app-social [big]="true" class="c-soc" />
      </section>
      <section class="c-form panel">
        @if (sent()) {
          <h3>¡Mensaje enviado!</h3>
          <p>Gracias por escribirnos. Te responderemos lo antes posible por el medio que nos dejaste.</p>
          <p><button class="btn alt" type="button" (click)="sent.set(false)">Enviar otro mensaje</button></p>
        } @else {
          <h3>O déjanos un mensaje</h3>
          <label>Nombre<input [(ngModel)]="f.name" autocomplete="name" /></label>
          <label>Correo<input type="email" [(ngModel)]="f.email" autocomplete="email" /></label>
          <label
            >Celular (WhatsApp)<input
              [(ngModel)]="f.phone"
              inputmode="tel"
              autocomplete="tel"
              placeholder="941 411 955  o  +1 831 555 1234"
            /><small>{{ phoneHint }}</small></label
          >
          <label>Número de pedido (opcional)<input [(ngModel)]="f.order_ref" inputmode="numeric" /></label>
          <label>Mensaje<textarea rows="5" maxlength="1500" [(ngModel)]="f.message"></textarea></label>
          <p class="hint">Déjanos tu correo o tu celular para poder responderte.</p>
          @if (error()) {
            <p role="alert" class="err">{{ error() }}</p>
          }
          <p>
            <button class="btn" type="button" (click)="send()" [disabled]="busy()">Enviar mensaje</button>
          </p>
        }
      </section>
    </div>
  </main>`,
})
export class Contacto {
  api = inject(Api);
  wa = WHATSAPP;
  mail = EMAIL;
  phoneHint = PHONE_HINT;
  sent = signal(false);
  busy = signal(false);
  error = signal('');
  f = { name: '', email: '', phone: '', order_ref: '', message: '' };
  send() {
    const f = this.f;
    if (f.name.trim().length < 2 || f.message.trim().length < 5) {
      this.error.set('Escribe tu nombre y tu mensaje.');
      return;
    }
    const phone = f.phone.trim() ? normalizePhone(f.phone) : '';
    if (phone === null) {
      this.error.set(PHONE_ERROR);
      return;
    }
    if (!f.email.trim() && !phone) {
      this.error.set('Déjanos tu correo o tu celular para poder responderte.');
      return;
    }
    this.error.set('');
    this.busy.set(true);
    this.api.contact({ ...f, phone, email: f.email.trim() || null }).subscribe({
      next: () => {
        this.busy.set(false);
        this.sent.set(true);
        this.f = { name: '', email: '', phone: '', order_ref: '', message: '' };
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

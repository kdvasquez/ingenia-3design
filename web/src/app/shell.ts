/**
 * The page frame that wraps every route: top bar, header and menu, floating WhatsApp button, footer.
 */
import { Component, HostListener, inject, signal } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive, Router, NavigationEnd } from '@angular/router';
import { Cart, WHATSAPP } from './services';
import { Social } from './ui';
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Social],
  template: ` <div class="bar">
      <app-social />
      <p class="msg">Envíos a todo el Perú</p>
      <span class="sp"></span>
    </div>
    <header class="top" [class.sm]="small()">
      <div class="row">
        <button
          class="menu"
          type="button"
          (click)="open.set(!open())"
          [attr.aria-expanded]="open()"
          aria-label="Menú"
        >
          <span></span><span></span><span></span>
        </button>
        <a routerLink="/" class="brand" aria-label="Ingenia 3Design, ir al inicio"
          ><span class="wm"><span class="wm1">INGENIA</span><span class="wm2">3Design</span></span></a
        >
        <a routerLink="/carrito" class="btn alt cart">Mi pedido ({{ cart.count() }})</a>
      </div>
      <nav class="main" [class.open]="open()" aria-label="Principal">
        @for (l of links; track l[0]) {
          <a [routerLink]="l[0]" routerLinkActive="act" [routerLinkActiveOptions]="{ exact: l[0] === '/' }">{{
            l[1]
          }}</a>
        }
      </nav>
    </header>
    <router-outlet />
    <a
      class="fab"
      [href]="'https://wa.me/' + wa"
      target="_blank"
      rel="noopener"
      aria-label="Escríbenos por WhatsApp"
      ><svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linejoin="round"
        />
        <path
          d="M9 8.3c.3 2.7 3 5.4 5.7 5.7l1.3-1.3-1.9-1-.8.7c-.9-.4-2-1.5-2.4-2.4l.7-.8-1-1.9L9 8.3z"
          fill="currentColor"
        /></svg
    ></a>
    <footer class="foot">
      <div class="foot-in">
        <div class="fcol brandcol">
          <span class="fwm"><span>INGENIA</span><span>3Design</span></span>
          <p class="ftag">Impresión 3D en Arequipa. Figuras, adornos y regalos hechos a tu medida.</p>
          <app-social [big]="true" [lean]="true" />
        </div>
        <div class="fcol">
          <h3>Tienda</h3>
          <ul>
            <li><a routerLink="/catalogo">Catálogo</a></li>
            <li><a routerLink="/ofertas">Ofertas</a></li>
            <li><a routerLink="/cotizar">Pedir una cotización</a></li>
            <li><a routerLink="/nosotros">Nosotros</a></li>
          </ul>
        </div>
        <div class="fcol">
          <h3>Contacto</h3>
          <a class="fnum" [href]="'https://wa.me/' + wa">941 411 955</a>
          <ul>
            <li><a href="mailto:ingenia3design@gmail.com">ingenia3design&#64;gmail.com</a></li>
            <li><a routerLink="/contacto">Formulario de contacto</a></li>
          </ul>
        </div>
        <div class="fcol">
          <h3>Atención al cliente</h3>
          <ul>
            <li><a routerLink="/politica-de-envios">Política de envíos</a></li>
            <li><a routerLink="/politica-de-devoluciones">Política de devoluciones</a></li>
            <li><a routerLink="/politica-de-privacidad">Política de privacidad</a></li>
            <li><a routerLink="/terminos">Términos del servicio</a></li>
          </ul>
        </div>
      </div>
      <p class="small">© Ingenia 3Design · Arequipa, Perú</p>
    </footer>`,
  styles: [
    `
      .bar {
        background: var(--sand);
        color: var(--deep);
        font-size: 0.85rem;
        padding: 0.35rem 1.25rem;
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        gap: 1rem;
      }
      .bar .msg {
        margin: 0;
        text-align: center;
      }
      .bar .msg a {
        color: var(--deep);
        font-weight: 700;
        text-decoration: none;
        margin-left: 0.3rem;
        white-space: nowrap;
      }
      .bar .msg a:hover {
        text-decoration: underline;
      }
      .top {
        background: var(--deep);
        border-bottom: 1px solid rgba(227, 195, 160, 0.25);
        position: sticky;
        top: 0;
        z-index: 50;
      }
      .row {
        max-width: 1240px;
        margin: auto;
        padding: 0.6rem 1.25rem 0.2rem;
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        gap: 1rem;
      }
      .brand {
        grid-column: 2;
        display: flex;
        text-decoration: none;
      }
      .wm {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        color: var(--sand);
        padding: 0.1rem 0.5rem;
        font-family: 'Cormorant Garamond', Georgia, 'Times New Roman', serif;
        line-height: 1;
        transition: transform 0.3s;
      }
      .wm1 {
        font-weight: 600;
        font-size: 2.3rem;
        letter-spacing: 0.14em;
        margin-right: -0.14em;
      }
      .wm2 {
        font-weight: 600;
        font-size: 1.75rem;
        margin-top: 0.05rem;
        letter-spacing: 0.01em;
        transition: font-size 0.3s;
      }
      .brand:hover .wm {
        transform: translateY(-2px);
      }
      .cart {
        grid-column: 3;
        justify-self: end;
        padding: 0.45rem 1.1rem;
        white-space: nowrap;
        border-color: var(--sand);
        color: var(--sand);
      }
      .cart:hover {
        background: rgba(227, 195, 160, 0.15);
      }
      nav.main {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 0.3rem 1.8rem;
        padding: 0.2rem 1rem 0.8rem;
      }
      nav.main a {
        color: var(--cream);
        text-decoration: none;
        font-size: 0.88rem;
        font-weight: 500;
        letter-spacing: 0.06em;
        padding: 0.25rem 0;
        border-bottom: 2px solid transparent;
        transition: border-color 0.2s;
      }
      nav.main a:hover,
      nav.main a.act {
        border-bottom-color: var(--amber);
      }
      .top.sm .wm1 {
        font-size: 1.6rem;
      }
      .top.sm .wm2 {
        font-size: 1.2rem;
      }
      .top.sm .row {
        padding-top: 0.35rem;
      }
      .top.sm nav.main {
        padding-bottom: 0.5rem;
      }
      .menu {
        display: none;
        grid-column: 1;
        background: none;
        border: 0;
        padding: 0.4rem;
        cursor: pointer;
        justify-self: start;
      }
      .menu span {
        display: block;
        width: 24px;
        height: 2px;
        background: var(--sand);
        margin: 5px 0;
        border-radius: 2px;
      }
      .fab {
        position: fixed;
        right: 1.1rem;
        bottom: 1.1rem;
        z-index: 60;
        width: 54px;
        height: 54px;
        border-radius: 50%;
        background: #25a15a;
        color: #fff;
        display: grid;
        place-items: center;
        box-shadow: 0 6px 18px rgba(2, 28, 32, 0.3);
      }
      .fab svg {
        width: 30px;
        height: 30px;
      }
      .foot {
        background: var(--deep);
        color: var(--cream);
        margin-top: 2rem;
        border-radius: var(--r-lg) var(--r-lg) 0 0;
      }
      .foot-in {
        max-width: 1180px;
        margin: auto;
        padding: 3rem 1.5rem 2rem;
        display: grid;
        grid-template-columns: 1.5fr 0.9fr 1.2fr 1.1fr;
        gap: 2.5rem;
      }
      .fcol h3 {
        font: 600 1.05rem var(--font-head);
        color: var(--sand);
        margin: 0 0 1rem;
      }
      .fcol ul {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .fcol li {
        margin: 0.55rem 0;
      }
      .fcol a {
        color: var(--cream);
        text-decoration: none;
        opacity: 0.9;
        font-size: 0.95rem;
      }
      .fcol a:hover {
        text-decoration: underline;
        opacity: 1;
      }
      .fwm {
        display: inline-flex;
        flex-direction: column;
        align-items: flex-end;
        font-family: 'Cormorant Garamond', Georgia, serif;
        color: var(--sand);
        line-height: 1;
        font-weight: 600;
      }
      .fwm span:first-child {
        font-size: 1.9rem;
        letter-spacing: 0.14em;
        margin-right: -0.14em;
      }
      .fwm span:last-child {
        font-size: 1.45rem;
      }
      .ftag {
        margin: 1rem 0 1.2rem;
        color: var(--sand);
        opacity: 0.85;
        font-size: 0.92rem;
        max-width: 30ch;
      }
      .fcol a.fnum {
        display: inline-block;
        margin: 0 0 0.6rem;
        font: 700 1.7rem var(--font-head);
        color: var(--amber);
        letter-spacing: 0.02em;
        opacity: 1;
      }
      .small {
        text-align: center;
        opacity: 0.75;
        font-size: 0.85rem;
        margin: 0 auto;
        padding: 1.1rem 1.25rem 1.8rem;
        border-top: 1px solid rgba(227, 195, 160, 0.18);
        max-width: 1180px;
      }
      @media (max-width: 900px) {
        .row {
          grid-template-columns: auto 1fr auto;
        }
        .menu {
          display: block;
        }
        .brand {
          grid-column: 2;
          justify-self: center;
        }
        nav.main {
          display: none;
          position: absolute;
          left: 0;
          right: 0;
          top: 100%;
          background: var(--deep);
          border-bottom: 1px solid rgba(227, 195, 160, 0.25);
          flex-direction: column;
          align-items: center;
          padding: 0.6rem 1.25rem 1rem;
          gap: 0.2rem;
          box-shadow: 0 12px 20px rgba(2, 28, 32, 0.08);
        }
        nav.main.open {
          display: flex;
        }
      }
      @media (max-width: 520px) {
        .cart {
          padding: 0.4rem 0.7rem;
          font-size: 0.85rem;
        }
        .wm1 {
          font-size: 1.6rem;
        }
        .wm2 {
          font-size: 1.25rem;
        }
      }
      @media (max-width: 900px) {
        .foot-in {
          grid-template-columns: 1fr 1fr;
        }
      }
      @media (max-width: 560px) {
        .foot-in {
          grid-template-columns: 1fr;
        }
      }
      @media (max-width: 700px) {
        .bar {
          grid-template-columns: 1fr;
          justify-items: center;
          gap: 0.25rem;
        }
        .bar .sp {
          display: none;
        }
      }
    `,
  ],
})
export class AppComponent {
  cart = inject(Cart);
  wa = WHATSAPP;
  open = signal(false);
  small = signal(false);
  links = [
    ['/', 'Inicio'],
    ['/catalogo', 'Catálogo'],
    ['/ofertas', 'Ofertas'],
    ['/cotizar', 'Cotizar'],
    ['/nosotros', 'Nosotros'],
    ['/testimonios', 'Testimonios'],
    ['/contacto', 'Contacto'],
  ];
  /**
   * Shrinks the header once you scroll down, and restores it near the top.
   * Two different thresholds on purpose: shrinking changes the header height (about 19px), which nudges the scroll
   * position. With a single threshold that nudge crossed it again and the header flickered forever.
   */
  @HostListener('window:scroll') onScroll() {
    const y = window.scrollY;
    if (y > 140) this.small.set(true);
    else if (y < 40) this.small.set(false);
  }
  constructor() {
    inject(Router).events.subscribe((e) => {
      if (e instanceof NavigationEnd) this.open.set(false);
    });
  }
}

/**
 * Small reusable pieces: scroll-reveal animation, social icons and the add-to-order button.
 */
import { Component, Directive, ElementRef, inject, input } from '@angular/core';
import { Cart, EMAIL, FACEBOOK, INSTAGRAM, Product, TIKTOK, WHATSAPP } from './services';

/** Hace aparecer el elemento con una animación suave cuando entra en pantalla. */
@Directive({ selector: '[reveal]', standalone: true })
export class Reveal {
  constructor() {
    const el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    el.classList.add('rv');
    if (typeof IntersectionObserver === 'undefined') {
      el.classList.add('in');
      return;
    }
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          el.classList.add('in');
          io.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -30px 0px' },
    );
    io.observe(el);
  }
}

/** Íconos de WhatsApp, Facebook e Instagram con sus enlaces. */
@Component({
  selector: 'app-social',
  standalone: true,
  template: ` <span class="soc" [class.big]="big()">
    @if (!lean()) {
      <a
        [href]="'https://wa.me/' + wa"
        target="_blank"
        rel="noopener"
        aria-label="WhatsApp: 941 411 955"
        title="WhatsApp"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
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
    }
    <a [href]="fb" target="_blank" rel="noopener" aria-label="Facebook de Ingenia 3Design" title="Facebook">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M13.5 22v-8.2h2.8l.5-3.3h-3.3V8.4c0-.9.3-1.6 1.7-1.6h1.7V3.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.4H7.4v3.3h2.8V22h3.3z"
          fill="currentColor"
        /></svg
    ></a>
    <a [href]="ig" target="_blank" rel="noopener" aria-label="Instagram de Ingenia 3Design" title="Instagram">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect
          x="3.5"
          y="3.5"
          width="17"
          height="17"
          rx="5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
        />
        <circle cx="12" cy="12" r="3.9" fill="none" stroke="currentColor" stroke-width="1.7" />
        <circle cx="17.1" cy="6.9" r="1.1" fill="currentColor" /></svg
    ></a>
    <a [href]="tt" target="_blank" rel="noopener" aria-label="TikTok de Ingenia 3Design" title="TikTok">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M14 3v11.2a3.2 3.2 0 1 1-3.2-3.2"
          fill="none"
          stroke="currentColor"
          stroke-width="1.9"
          stroke-linecap="round"
        />
        <path
          d="M14 3c.3 2.6 1.9 4.3 4.6 4.5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.9"
          stroke-linecap="round"
        /></svg
    ></a>
    @if (!lean()) {
      <a [href]="'mailto:' + em" aria-label="Correo: ingenia3design@gmail.com" title="Correo">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect
            x="3.5"
            y="5.5"
            width="17"
            height="13"
            rx="2.5"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
          />
          <path
            d="m4.5 7.5 7.5 5.5 7.5-5.5"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
          /></svg
      ></a>
    }
  </span>`,
})
export class Social {
  big = input(false);
  lean = input(false);
  wa = WHATSAPP;
  fb = FACEBOOK;
  ig = INSTAGRAM;
  tt = TIKTOK;
  em = EMAIL;
}

/**
 * Add-to-order control used on product cards and in the photo viewer.
 * Not in the order yet -> "Agregar al pedido". Already in it -> shows how many, with − / + and "Quitar".
 */
@Component({
  selector: 'app-add-to-cart',
  standalone: true,
  template: `
    @if (cart.qtyOf(product().id); as qty) {
      <div class="qty in-cart" [class.on-dark]="dark()">
        <button type="button" aria-label="Quitar una unidad" (click)="cart.setQty(product().id, qty - 1)">
          −
        </button>
        <button
          type="button"
          aria-label="Agregar una más"
          [disabled]="qty >= product().stock"
          (click)="cart.setQty(product().id, qty + 1)"
        >
          +
        </button>
        <span aria-live="polite">{{ qty }} en tu pedido</span>
      </div>
    } @else {
      <button
        [class]="big() ? 'btn' : 'add'"
        type="button"
        [disabled]="product().stock === 0"
        (click)="cart.add(product())"
      >
        {{ product().stock === 0 ? 'Agotado' : 'Agregar al pedido' }}
      </button>
    }
  `,
})
export class AddToCart {
  cart = inject(Cart);
  product = input.required<Product>();
  /** Larger "btn" style for the photo viewer. */
  big = input(false);
  /** Light text for dark backgrounds (the photo viewer). */
  dark = input(false);
}

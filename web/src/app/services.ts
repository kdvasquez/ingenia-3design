/**
 * Shared logic: constants (phone, social links), data types, Api (every call to the backend lives here) and Cart (the shopping cart state).
 */
import { Injectable, signal, computed, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs';
import { API_BASE } from './api-base';
export interface Product {
  id: number;
  name: string;
  category: string;
  description: string;
  price: number;
  sale_price: number | null;
  stock: number;
  image_url: string | null;
  featured: boolean;
}
export interface AdminProduct extends Product {
  active: boolean;
}
/** Photos uploaded in /admin are served by the API; the original catalog photos live with the website. */
export const imgUrl = (u: string | null) => (u && u.startsWith('/api/') ? API_BASE + u : u);
const withImg = <T extends Product>(p: T): T => ({ ...p, image_url: imgUrl(p.image_url) });
export const CATEGORIES: Record<string, string> = {
  coleccionables: 'Coleccionables',
  decoracion: 'Decoración para el hogar',
  personalizados: 'Productos personalizados',
  doglover: 'Temática Dog Lover',
  articulados: 'Articulados',
  fidget: 'Fidget y sensoriales',
};
export const WHATSAPP = '51941411955';
export const FACEBOOK = 'https://www.facebook.com/Ingenia.3Design/';
export const EMAIL = 'ingenia3design@gmail.com';
export const TIKTOK = 'https://www.tiktok.com/@ingenia.3design';
export const INSTAGRAM = 'https://www.instagram.com/ingenia.3design/';
export const money = (n: number) => 'S/ ' + Number(n).toFixed(2);
@Injectable({ providedIn: 'root' })
export class Api {
  http = inject(HttpClient);
  products(p: { category?: string; offers?: boolean; featured?: boolean }) {
    return this.http
      .get<Product[]>(`${API_BASE}/api/products`, {
        params: {
          ...(p.category ? { category: p.category } : {}),
          ...(p.offers ? { offers: true } : {}),
          ...(p.featured ? { featured: true } : {}),
        },
      })
      .pipe(map((list) => list.map(withImg)));
  }
  /** The customer's own order page. The token goes in a header so it stays out of server logs. */
  orderPage(id: number, token: string) {
    return this.http.get<OrderPage>(`${API_BASE}/api/orders/${id}`, { headers: { 'X-Order-Token': token } });
  }
  adminProducts(key: string) {
    return this.http
      .get<AdminProduct[]>(`${API_BASE}/api/admin/products`, { headers: { 'X-Admin-Key': key } })
      .pipe(map((list) => list.map(withImg)));
  }
  createProduct(key: string, body: unknown) {
    return this.http
      .post<AdminProduct>(`${API_BASE}/api/admin/products`, body, { headers: { 'X-Admin-Key': key } })
      .pipe(map(withImg));
  }
  updateProduct(key: string, id: number, body: unknown) {
    return this.http
      .patch<AdminProduct>(`${API_BASE}/api/admin/products/${id}`, body, { headers: { 'X-Admin-Key': key } })
      .pipe(map(withImg));
  }
  productPhoto(key: string, id: number, file: File) {
    const f = new FormData();
    f.append('file', file);
    return this.http
      .post<AdminProduct>(`${API_BASE}/api/admin/products/${id}/foto`, f, { headers: { 'X-Admin-Key': key } })
      .pipe(map(withImg));
  }
  order(body: unknown) {
    return this.http.post<OrderResult>(`${API_BASE}/api/orders`, body);
  }
  voucher(id: number, token: string, file: File) {
    const f = new FormData();
    f.append('token', token);
    f.append('file', file);
    return this.http.post(`${API_BASE}/api/orders/${id}/comprobante`, f);
  }
  contact(body: unknown) {
    return this.http.post<{ id: number }>(`${API_BASE}/api/contact`, body);
  }
  adminContacts(key: string) {
    return this.http.get<AdminContact[]>(`${API_BASE}/api/admin/contacts`, {
      headers: { 'X-Admin-Key': key },
    });
  }
  quote(f: FormData) {
    return this.http.post<{ id: number }>(`${API_BASE}/api/quotes`, f);
  }
  // Panel de la dueña
  adminOrders(key: string) {
    return this.http.get<AdminOrder[]>(`${API_BASE}/api/admin/orders`, { headers: { 'X-Admin-Key': key } });
  }
  adminQuotes(key: string) {
    return this.http.get<AdminQuote[]>(`${API_BASE}/api/admin/quotes`, { headers: { 'X-Admin-Key': key } });
  }
  setOrder(key: string, id: number, status: string) {
    return this.http.patch(
      `${API_BASE}/api/admin/orders/${id}/estado`,
      { status },
      { headers: { 'X-Admin-Key': key } },
    );
  }
  setQuote(key: string, id: number, status: string) {
    return this.http.patch(
      `${API_BASE}/api/admin/quotes/${id}/estado`,
      { status },
      { headers: { 'X-Admin-Key': key } },
    );
  }
  adminFile(key: string, name: string) {
    return this.http.get(`${API_BASE}/api/admin/files/${name}`, {
      headers: { 'X-Admin-Key': key },
      responseType: 'blob',
    });
  }
}
export interface OrderResult {
  id: number;
  token: string;
  total: number;
  deposit: number;
  balance: number;
  pay_info: string;
  link: string;
}
export interface OrderPage {
  id: number;
  created: string;
  first_name: string;
  status: 'pendiente' | 'adelanto_pagado' | 'pagado' | 'cancelado';
  status_label: string;
  items: { name: string; qty: number; unit_price: number }[];
  total: number;
  deposit: number;
  balance: number;
  payment_method: string;
  pay_info: string;
  delivery: string;
  has_voucher: boolean;
  has_email: boolean;
  expires_at: string | null;
  confirm_promise: string;
}
export interface AdminOrder {
  id: number;
  created: string;
  name: string;
  phone: string;
  email: string | null;
  delivery: string;
  address: string;
  doc_type: string;
  doc_number: string;
  payment_method: string;
  status: string;
  total: number;
  deposit: number;
  voucher: string | null;
  notes: string;
  link: string;
  items: { name: string; qty: number; unit_price: number }[];
}
export interface AdminContact {
  id: number;
  created: string;
  name: string;
  phone: string;
  email: string | null;
  order_ref: string;
  message: string;
}
export interface AdminQuote {
  id: number;
  created: string;
  name: string;
  phone: string;
  email: string | null;
  description: string;
  files: string[];
  status: string;
}
@Injectable({ providedIn: 'root' })
export class Cart {
  lines = signal<{ p: Product; qty: number }[]>([]);
  count = computed(() => this.lines().reduce((a, l) => a + l.qty, 0));
  /** How many units of this product are in the cart (0 if none). */
  qtyOf(id: number) {
    return this.lines().find((l) => l.p.id === id)?.qty ?? 0;
  }
  total = computed(() => this.lines().reduce((a, l) => a + Number(l.p.sale_price ?? l.p.price) * l.qty, 0));
  add(p: Product) {
    this.lines.update((ls) => {
      const l = ls.find((x) => x.p.id === p.id);
      return l
        ? ls.map((x) => (x === l ? { ...x, qty: Math.min(x.qty + 1, p.stock) } : x))
        : [...ls, { p, qty: 1 }];
    });
  }
  setQty(id: number, q: number) {
    this.lines.update((ls) =>
      ls.flatMap((l) => (l.p.id !== id ? [l] : q <= 0 ? [] : [{ ...l, qty: Math.min(q, l.p.stock) }])),
    );
  }
  remove(id: number) {
    this.lines.update((ls) => ls.filter((l) => l.p.id !== id));
  }
  clear() {
    this.lines.set([]);
  }
}

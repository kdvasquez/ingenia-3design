/**
 * Route table: which page (component) is shown for each URL. Add a new page here.
 */
import { Routes } from '@angular/router';
import { Home, Catalogo, Nosotros, Testimonios, Contacto } from './pages';
import { Carrito } from './carrito';
import { Pedido } from './pedido';
import { Cotizar } from './cotizar';
import { Admin } from './admin';
import { Politica } from './politicas';
export const routes: Routes = [
  { path: '', component: Home, title: 'Ingenia 3Design | Impresión 3D en Arequipa' },
  { path: 'catalogo', component: Catalogo, title: 'Catálogo | Ingenia 3Design' },
  { path: 'ofertas', component: Catalogo, data: { offers: true }, title: 'Ofertas | Ingenia 3Design' },
  { path: 'nosotros', component: Nosotros, title: 'Nosotros | Ingenia 3Design' },
  { path: 'testimonios', component: Testimonios, title: 'Testimonios | Ingenia 3Design' },
  { path: 'contacto', component: Contacto, title: 'Contacto | Ingenia 3Design' },
  { path: 'cotizar', component: Cotizar, title: 'Cotizar | Ingenia 3Design' },
  { path: 'admin', component: Admin, title: 'Panel | Ingenia 3Design' },
  {
    path: 'politica-de-envios',
    component: Politica,
    data: { doc: 'envios' },
    title: 'Política de envíos | Ingenia 3Design',
  },
  {
    path: 'politica-de-devoluciones',
    component: Politica,
    data: { doc: 'devoluciones' },
    title: 'Política de devoluciones | Ingenia 3Design',
  },
  {
    path: 'politica-de-privacidad',
    component: Politica,
    data: { doc: 'privacidad' },
    title: 'Política de privacidad | Ingenia 3Design',
  },
  {
    path: 'terminos',
    component: Politica,
    data: { doc: 'terminos' },
    title: 'Términos del servicio | Ingenia 3Design',
  },
  { path: 'carrito', component: Carrito, title: 'Tu pedido | Ingenia 3Design' },
  { path: 'pedido/:id', component: Pedido, title: 'Tu pedido | Ingenia 3Design' },
  { path: '**', redirectTo: '' },
];

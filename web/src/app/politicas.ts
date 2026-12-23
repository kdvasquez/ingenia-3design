/**
 * Policy pages (shipping, returns, privacy, terms). All four share one component; the text lives in DOCS below.
 */
import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { WHATSAPP } from './services';
type Sec = [string, string];
const DOCS: Record<string, { title: string; secs: Sec[] }> = {
  envios: {
    title: 'Política de envíos',
    secs: [
      [
        'Envíos a todo el Perú',
        'Enviamos nuestros productos a todo el Perú a través de agencias de transporte. También ofrecemos recojo y delivery en Arequipa.',
      ],
      [
        'Cómo coordinamos tu envío',
        'Cuando confirmamos tu adelanto empezamos a preparar tu pedido. Te escribimos por WhatsApp para acordar la forma de entrega, la agencia y el plazo según tu ciudad y el producto.',
      ],
      [
        'Costo del envío',
        'El costo depende del destino y de la agencia. Te lo informamos antes de que pagues el saldo.',
      ],
      [
        'Plazos',
        'Cada pieza se imprime y se termina a mano, por eso el plazo varía según el producto. Te lo confirmamos por WhatsApp al aceptar tu pedido.',
      ],
      [
        'Al recibir tu pedido',
        'Revisa que el paquete llegue en buen estado. Si notas algún problema, escríbenos por WhatsApp con fotos lo antes posible.',
      ],
    ],
  },
  devoluciones: {
    title: 'Política de devoluciones',
    secs: [
      [
        'Productos hechos para ti',
        'Nuestros productos se imprimen y se preparan bajo pedido, y muchos son personalizados. Por eso no aceptamos cambios ni devoluciones por cambio de opinión una vez iniciada la producción.',
      ],
      [
        'Producto dañado o distinto a lo acordado',
        'Si tu pedido llega dañado o no corresponde a lo acordado, escríbenos por WhatsApp dentro de las 48 horas de recibido, con fotos del producto y del empaque. Lo revisaremos y te ofreceremos una reparación, un cambio o la devolución del dinero.',
      ],
      [
        'Cancelaciones',
        'Puedes cancelar tu pedido antes de que empecemos a producirlo. Escríbenos por WhatsApp lo antes posible.',
      ],
      ['Libro de reclamaciones', 'Si tienes un reclamo o una queja, escríbenos y lo atenderemos.'],
    ],
  },
  privacidad: {
    title: 'Política de privacidad',
    secs: [
      [
        'Qué datos recogemos',
        'Cuando haces un pedido o pides una cotización recogemos tu nombre, celular, correo (si lo indicas), datos de entrega, datos para tu comprobante (DNI o RUC) y las imágenes que nos subas, como tu comprobante de pago o tus referencias.',
      ],
      [
        'Para qué los usamos',
        'Solo para atender tu pedido o cotización, coordinar la entrega, emitir tu comprobante y comunicarnos contigo sobre ello.',
      ],
      [
        'Con quién los compartimos',
        'No vendemos tus datos. Solo los compartimos con la agencia de transporte cuando es necesario para entregarte tu pedido.',
      ],
      [
        'Cómo los protegemos',
        'Guardamos tu información en nuestros sistemas con acceso restringido. Las imágenes que subes solo las ve el equipo de Ingenia 3Design.',
      ],
      [
        'Tus derechos',
        'Puedes pedirnos que consultemos, corrijamos o eliminemos tus datos escribiéndonos por WhatsApp o al correo ingenia3design@gmail.com.',
      ],
    ],
  },
  terminos: {
    title: 'Términos del servicio',
    secs: [
      [
        'Pedidos y precios',
        'Los precios están en soles (S/). Los productos y su stock pueden cambiar sin previo aviso. Al enviar tu pedido aceptas estos términos.',
      ],
      [
        'Adelanto y pago',
        'Para empezar a preparar tu pedido pedimos un adelanto del 50 % por Yape, Plin o transferencia bancaria. Tu pedido se confirma cuando verificamos ese pago; lo hacemos el mismo día (lunes a sábado). Si no recibimos el adelanto en 48 horas, el pedido se cancela y los productos vuelven a estar disponibles. El saldo se paga al recibir o antes del envío.',
      ],
      [
        'Productos personalizados y cotizaciones',
        'Las cotizaciones por imagen de referencia son una estimación. El precio final y el plazo se confirman por WhatsApp antes de pagar el adelanto.',
      ],
      [
        'Colores y acabados',
        'Las piezas se imprimen en 3D y se terminan a mano, por eso pueden existir pequeñas diferencias de color o textura respecto a las fotos.',
      ],
      [
        'Propiedad de los diseños',
        'Los diseños y fotografías de este sitio pertenecen a Ingenia 3Design. Al subir imágenes de referencia declaras que puedes usarlas para tu pedido.',
      ],
      ['Contacto', 'Para cualquier consulta escríbenos por WhatsApp al 941 411 955.'],
    ],
  },
};
@Component({
  standalone: true,
  imports: [RouterLink],
  template: ` <main style="max-width:760px">
    <header class="sec-head">
      <h2>{{ d.title }}</h2>
    </header>
    @for (s of d.secs; track s[0]) {
      <section class="doc">
        <h3>{{ s[0] }}</h3>
        <p>{{ s[1] }}</p>
      </section>
    }
    <p style="text-align:center;margin-top:2.5rem">
      <a class="btn" [href]="'https://wa.me/' + wa">Escríbenos por WhatsApp</a>
    </p>
  </main>`,
})
export class Politica {
  d = DOCS[inject(ActivatedRoute).snapshot.data['doc']];
  wa = WHATSAPP;
}

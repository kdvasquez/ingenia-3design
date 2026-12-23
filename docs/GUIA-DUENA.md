# Guía de la tienda Ingenia 3Design (para la dueña)
Backend: `docker compose up` (API en :8000, docs en /docs). Para publicar la web: `docs/DEPLOYMENT.md` (en inglés). Frontend: `cd web && npm install && npm start` (http://localhost:4200).

## Pedidos, adelanto del 50 % y avisos
1. El cliente arma su pedido (o pide una **cotización** con fotos en `/cotizar`).
2. Al confirmar, el sistema calcula el adelanto (50 %), le muestra cómo pagar (Yape, Plin o transferencia) y, si dejó correo, le envía el resumen.
3. El cliente paga desde su app y sube la captura del comprobante (o la manda por WhatsApp).
4. La dueña recibe un aviso por **correo** (pedido nuevo, comprobante, cotización nueva). Entra a `/admin` con la `ADMIN_KEY`, revisa el comprobante y toca **Confirmar adelanto**: al cliente le llega el correo de confirmación.
Sin credenciales configuradas, los avisos solo se escriben en el log (`docker compose logs api`), así puedes probar todo.
Los correos salen por Brevo (`BREVO_API_KEY`) o por SMTP; ver `.env.example` y `docs/DEPLOYMENT.md`.

### WhatsApp automático (opcional)
Requiere una cuenta de WhatsApp Business Platform (Meta): número, token y una plantilla aprobada llamada `aviso_ingenia` con un solo texto variable `{{1}}` en el cuerpo (por ejemplo: "Ingenia 3Design: {{1}}"). Mientras no lo actives, la dueña recibe el correo y el cliente puede escribirle por WhatsApp con el botón del pedido.

## Fotos y datos de muestra
Las fotos están en `web/public/productos/` (recortadas del catálogo 2026). Los productos de muestra están en `api/seed_data.py`:
los precios son los "desde" del catálogo; los descuentos y el stock son ejemplos.
Si quieres mostrar un QR de Yape, guarda la imagen como `web/public/pagos/qr.png` (aparece en la página de pago).
Si ya tenías la base de datos, los pedidos no se borran: las columnas nuevas se agregan solas al iniciar.

Si guardas una foto de tu trabajo como `web/public/proceso.jpg`, aparece sola en la página "Nosotros". Si no existe, no se muestra nada.

## Panel de la dueña (/admin)
- **Pedidos:** confirma el adelanto después de verlo en tu Yape/Plin. Los pedidos sin comprobante se cancelan solos a las 48 horas y el stock vuelve.
- **Productos:** cambia precios, ofertas, stock y descripciones; oculta productos agotados o que ya no vendes; agrega productos nuevos con una foto del celular (se ajusta sola).
- Cada cliente tiene la página de su pedido (el enlace le llega por correo y va en su mensaje de WhatsApp).


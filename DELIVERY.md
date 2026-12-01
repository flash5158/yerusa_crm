# Entrega — Yerusa Traveler's CRM

## Requisito del usuario (30-nov-2026)
Cuando el sistema esté terminado y probado, debe quedar CORRIENDO en la VM y expuesto con un enlace público para que Jaime entre desde su teléfono y lo revise.

## Plan de exposición
1. Levantar la app en la VM en un puerto fijo (3000 salvo que esté ocupado), con proceso supervisado para que siga corriendo.
2. Exponerla con ngrok y verificar la URL pública con una petición real desde fuera.
3. La URL entregada debe abrir el login del CRM con el logo de Yerusa Traveler's, verificada.

## Advertencia — túneles en esta VM
Los túneles han fallado antes por el proxy: cloudflared falla en TLS, localtunnel se queda mudo, serveo/SSH lo resetea el proxy 198.19.0.1:3128. Probar ngrok primero; si no conecta, NO declararlo funcionando sin verificarlo.

## Plan B (probado)
Despliegue temporal público en Vercel: proyecto staging creado por API, deploy --prod (la producción es pública; la preview con SSO no sirve). En ese caso entregar la URL de Vercel y explicar que ngrok no funcionó por el proxy.

## Credenciales demo para la revisión
- Admin (**Carlos La Hoz (Dirección)**): `admin@yerusatravelers.do` / `[contraseña demo eliminada en la versión final]`
- Vendedor (demo): `vendedor@yerusatravelers.do` / `[contraseña demo eliminada en la versión final]`
(Cambiar en producción. Inventario real vs. demo y procedimiento de re-seed limpio en `docs/datos-reales-vs-demo.md`.)

## Actualización 30-nov-2026 (Rediseño institucional + Pase móvil + Staging redesplegado)
- **URL pública staging:** https://crm-yerusa-staging.vercel.app (redesplegada en `--prod` con el rediseño institucional `institutional-v2`, pase móvil completo 390px y base de datos re-seedeada mostrando a **Carlos La Hoz (Dirección)**).
- **Limitación conocida del staging:** la base SQLite incluida en Vercel (`prisma/dev.db`) es de solo lectura en el entorno serverless (las vistas de lectura y login funcionan; las escrituras deben probarse en la instancia local en puerto 3000).
- **App local:** corriendo en `http://localhost:3000` con build de producción actualizado y BD limpia (`npm run db:seed`).

## Actualización 30-nov-2026 (Viajeros por cotización + Moneda dual DOP/USD + Proyección + Chat interno + Pulido final)
- **Funcionalidades entregadas:**
  1. Viajeros por cotización (`QuoteTraveler`) con cálculo de edad a la fecha de viaje, titular sugerido según tipo de cliente y tarifas por categoría (`Adulto / Niño / Infante`) sincronizadas entre cliente, servidor y facturación/XML e-CF.
  2. Moneda dual `DOP / USD` en cotizaciones con tasa de cambio congelada y conversión automática línea por línea a `DOP` al facturar conforme a normativa DGII.
  3. Proyección financiera a futuro en el panel `ADMIN` y consolidado de `/reportes` (promedio mensual, ritmo 6 meses, valor esperado del túnel, proyección combinada, tendencia con >= 3 meses y fórmulas visibles).
  4. Chat interno `/mensajes` (directos Director ↔ cada vendedor + canal grupal `Equipo`, tiempo real SSE + polling, badges de no leídos y RBAC estricto).
  5. Pulido estético institucional (`globals.css` v2.1) y fuentes `Inter` / `Newsreader` autoalojadas (`next/font/local`).
- **Staging Vercel actualizado:** https://crm-yerusa-staging.vercel.app verificado en vivo tras re-seed limpio (`COT-2026-0001` con 4 viajeros DOP y `COT-2026-0004` Miami USD @ `62.50`).

# Requisito de entrega — arranque en producción local (30-nov-2026)

- La app debe arrancar con el comando estándar de producción:
  `npm run build` + `npm run start`, en puerto fijo **3000**
  (salvo que esté ocupado; en ese caso documentar el puerto usado).
- El login debe mostrar el logo oficial de Yerusa Traveler's
  (`public/brand/logo.webp`).
- Documentar en README.md el puerto y el comando exacto de arranque.
- NO desplegar nada a internet ni abrir túneles: la exposición
  (ngrok o Vercel staging) la hará otro agente después de las pruebas.
- Verificación final: `npm run start` en puerto 3000 y comprobar con curl
  que `/login` responde 200 y que las páginas principales responden 200
  tras iniciar sesión.

# Sky Eggs: página web

Landing estática del juego de Roblox **Sky Eggs (Huevos del cielo)**. Público: niños. Idioma: español.

## Estructura

- `site/`: todo lo que se publica (sin paso de compilación).
  - `index.html`, `css/styles.css`, `js/main.js` (huevo interactivo).
  - `img/`: imágenes en WebP; `fonts/`: Lilita One y Baloo 2 auto-alojadas.
  - `__SITE_URL__` en HTML, `robots.txt` y `sitemap.xml` se reemplaza al construir la imagen (build arg `SITE_URL`).
- `site/creadores/`: página pública del Programa de Creadores (`index.html`) y panel con login de Discord (`panel/`). Estilos en `creadores.css`. Sin `style=` en línea (la CSP lo bloquea): usar clases o `el.style` desde JS.
- `site/admin/`: panel de métricas con login (datos de `/api/admin/*`). `noindex`. También se incrusta en el panel (`?embed=1`).
- `site/staff/`: página pública del programa de staff (generada).
- `api/`: API de "Prueba tu suerte" (Node 22 sin dependencias + `node:sqlite`). Sorteo en el servidor, búsqueda de cuenta por usuario o nombre visible, modo buzón y modo código, endpoints del juego (`/api/game/pull|ack|redeem` con `X-Game-Key`) y panel. Pruebas: `cd api && npm test`. Ver `DEPLOY.md` §6.
- `Dockerfile` + `docker/`: nginx con caché, gzip y cabeceras de seguridad. `/healthz` responde `ok`.
- `docker-compose.yml`: servicio `skyeggs-web` con labels de Traefik (dominio desde `.env`).
- `docker-compose.traefik.yml`: Traefik con Let's Encrypt, solo si el servidor no tiene uno.
- `.github/workflows/deploy.yml`: construye, publica en GHCR y despliega por SSH.

## Dominios

- Principal: `skyeggs.pro`. `www.skyeggs.pro`, `huevosdelcielo.pro` y `www.huevosdelcielo.pro` redirigen 301 al principal (labels de Traefik en `docker-compose.yml`). Todos apuntan a `173.249.60.5`.

## Enlaces clave (no cambiar sin pedirlo)

- Juego: https://www.roblox.com/es/games/77372347150746/Huevos-del-cielo
- Discord: https://discord.gg/sTgtR7KdGQ

## Instalación en el servidor

Seguir `DEPLOY.md` paso a paso. Resumen:

1. Clonar en `/opt/skyeggspage`, `cp .env.example .env` (ya trae `DOMAIN=skyeggs.pro` y `ALT_DOMAIN=huevosdelcielo.pro`).
2. Detectar si ya existe Traefik (`docker ps`, `docker network ls`) y ajustar `TRAEFIK_NETWORK`, `TRAEFIK_ENTRYPOINT`, `TRAEFIK_CERTRESOLVER`. Si no existe, crear la red `traefik` y levantar `docker-compose.traefik.yml`.
3. `docker compose up -d --build` y comprobar `curl -I https://$DOMAIN`.
4. Para el despliegue automático: clave SSH de despliegue, secrets `SSH_HOST`/`SSH_USER`/`SSH_KEY` y variable `DEPLOY_ENABLED=true` (y `SITE_URL=https://skyeggs.pro`, opcional) en GitHub.

No tocar otros contenedores ni la configuración de un Traefik existente sin confirmarlo con el dueño.

## Programa de creadores

- Tres actores con roles de Discord: admin (1 persona), moderadores y creadores; los aspirantes no tienen rol. API en `api/src/creators.js` (reglas), `discord.js` (OAuth) y `program.js` (niveles, packs, bono de Robux). Todo cambio de staff pasa por `audit()`.
- Los packs de `program.js` tienen que coincidir con `CreatorServiceConfig.Packs` del juego. El texto de la página pública (`site/creadores/index.html`) también los repite: actualizar los tres a la vez.
- Rangos automáticos, avisos al buzón y creadores antiguos: `api/src/lifecycle.js` (el texto de los avisos vive en el juego, `WebRewardServiceConfig.CreatorNotices`). Lista pública y panel de métricas del staff: `api/src/insights.js`; carrusel en `site/js/creators.js` (portada y /creadores/). Roles de Discord con bot opcional (`DISCORD_BOT_TOKEN`, `discord.js`).
- Guía para cada actor: pestaña "Guía" del panel y `docs/GUIA-PROGRAMA-CREADORES.md`.

## Programa de staff

- Rangos Helper → ModeratorJr → Moderator (roles de Discord en `config.discord.staffRoles`). Reglas en `api/src/staff.js`; rangos, comandos, tareas y preguntas del formulario en `api/src/staffProgram.js` (fuente única para la API, el panel y `/staff/`).
- `site/staff/index.html` se genera con `node scripts/build-staff-page.mjs`: no editarla a mano.
- Ajustes que cambia el Admin (metas, cuota semanal juego + Discord, ascensos, excusas): `api/src/staffSettings.js` (tabla `settings`). Actividad en Discord por REST: `api/src/discordActivity.js`. Inicio por rol: `api/src/home.js`. Anuncios con mención en el canal del staff: `api/src/announce.js`. Carrusel de `/staff/`: `site/staff/staff.js` + `GET /api/staff/public`.
- Excusas (2026-12-14): rango exacto + días de ausencia opcionales (`excuseRange`, `excuseOptions`), quien la presentó la corrige mientras está pendiente y el Admin edita cualquiera en Staff → Todas las excusas (`allExcuses`, `editExcuse`).
- Tareas: cuota obligatoria (`min`) + meta opcional (`goal`) por rango; 2 meses sin cuotas = baja un rango. Sin `;Duty`: cuenta el tiempo conectado menos el AFK.
- Capturas (2026-12-21): toda subida de imagen pasa por `uploadImage` de `panel.js` (redimensiona a ≤ 2000 px y manda JPEG); no llamar a `/api/creators/upload` con el archivo crudo. Puntos manuales del Admin: Staff → Sumar puntos (`staff_evidence.manual = 1`, `S.grantStaffPoints` / `revokeStaffPoints`; también suman en tareas automáticas).
- Juego: kind `staffset` en `WebRewardService`, `StaffActivity` (cuenta comandos y `;Duty`) y `Config.Commands.StaffTools` (`;Report`, `;sc`, `;Duty`, `;PlayerInfo`, `;StaffHelp`). Los comandos de cada rango viven en `Config.Roles` de HD Admin; si cambian, actualizar `staffProgram.js` y regenerar la página.
- Panel: barra lateral en `site/creadores/panel/` (`navGroups()` en `panel.js`); "Prueba tu suerte" se incrusta desde `/admin/?embed=1`.

## Bot de Discord y cuentas (2026-11-24)

- Para usar el panel hay que estar en el servidor de Discord **y** tener la cuenta de Roblox vinculada (`discord_users.roblox_user_id`, `C.linkAccount`, `POST /api/account/roblox`; la API responde `join_guild` / `link_roblox`). Al aprobar un creador o staff su cuenta pasa a ser la del panel (`syncAccount`).
- Roles pendientes: si aprueban a alguien que no está en el servidor, `sweepPendingRoles` (cada 10 min) y el login le ponen el rol cuando se une.
- `bot.js` (REST, botones con firma Ed25519 en `POST /api/discord/interactions`), `videos.js` (anuncio de videos aprobados), `eggAlerts.js` (alertas de huevos absurdos que manda el juego a `/api/game/egg-alert`), `assets.js` (imágenes del juego en `MEDIA_DIR`, catálogo de `/api/game/catalog`). Ver `DEPLOY.md` §9.
- `eventPortal.js` (2026-11-30, rehecho 2026-12-02): avisos del portal del evento de Krampus que manda el juego a `/api/game/event-portal` (`soon` / `open` / `closing`, una vez por hora). Publica en `DISCORD_EGG_CHANNEL` **un solo mensaje que se edita** (estado en `settings.event_portal_live`); `closePortalMessage` (temporizador de 1 min en `startLifecycle`) lo pasa a "cerrado" con la próxima apertura. Deduplica por `key` (tabla `event_portal_posts`) e ignora avisos viejos que llegan tarde. Discord no notifica ediciones: `open` vuelve a publicar con ping a @Egg Ping y borra el anterior (`EVENT_PORTAL_PING=false` = solo edición, sin ping). No requiere cambios en el juego.
- Login (2026-12-14): `GET /api/auth/discord/login` usa `prompt=none`; `?pick=1` usa `prompt=consent` ("¿No eres tú?"). Si Discord se queda en su pantalla de error (p. ej. «Debes verificar tu cuenta»: sesión de Discord sin verificar en ese navegador) nunca vuelve al callback: el panel marca el intento en `sessionStorage` (`se-login-try`) y, si la persona vuelve sin sesión, abre la ayuda `#login-help` (elegir cuenta, verificar/cerrar sesión en discord.com, incógnito) en vez de borrar caché.
- `relink.js` (2026-12-02): **re-vinculación de Discord**. El admin genera en el panel (Administración → Re-vincular Discord, `GET/POST /api/mod/relink`, `/revoke`) un enlace privado de un solo uso (`/api/auth/relink?t=…`, vence en 24 h por defecto, solo se guarda el hash en `discord_relinks`). La persona lo abre, elige su Discord nuevo (OAuth con `prompt=consent`) y el callback (`relinkCallback` en `app.js`) mueve en una transacción todo lo que tenga `discord_id` (creador, staff, evidencias, bonos, metas, solicitudes…) y la cuenta de Roblox a la cuenta nueva; el bot quita los roles de creador, staff y moderador de la vieja y los pone en la nueva. No mezcla con una cuenta nueva que ya tenga programa propio ni mueve cuentas de admin. Todo queda en el Registro (`relink.*`).

## Conexión con el juego

- El juego (place principal) tiene `WebRewardService`: cada ~60 s manda los jugadores conectados a `/api/game/pull`, recibe sus premios pendientes, los envía al buzón (`MailService.Send`, Id `web-<id>`, tirada de mascota de la rareza ganada) y confirma con `/api/game/ack`. Los códigos `SKY…` se canjean en la caja de Códigos del juego, que llama a `/api/game/redeem`.
- Las probabilidades viven en `api/src/config.js` (`TIERS`, la fuente de verdad) y se repiten como texto en `site/js/main.js`, la tabla `.odds` de `site/index.html`, `LUCK_TIERS` de `panel.js` y `site/admin/admin.js`: cambiar todos a la vez. Cambiarlas es decisión del dueño (2026-12-08: 40/20/13/8/8/6/5 % con **Ancestral 5 %**, tope diario `MAX_ANCESTRAL_PER_DAY` = 2; el juego necesita `ancestral` en `WebRewardServiceConfig.Tiers`).

## Idioma, menú del celular y métricas de la página (2026-12-08)

- `site/js/i18n.js` (en `<head>`, sin defer) en **todas** las páginas: español si el país de la IP habla español (`GET /api/geo`: api.country.is + ipwho.is en paralelo, gana el país hispanohablante; `GEO_LOOKUP_URL` / `GEO_FALLBACK_URL`, `off` apaga) **o** si el navegador está en español; inglés en el resto. Botón ES/EN (se recuerda), `?lang=en|es`, `?lang=auto` vuelve a la detección. Portada: `data-i18n` + diccionario `EN` de `i18n.js`. Resto: diccionario de frases español → inglés en `site/js/lang/` (`common.js`, `creadores.js`, `staff.js`, `panel.js`) con `SE.addDict` / `SE.addPatterns`; se traduce también lo que agregan los scripts (MutationObserver). **Si cambias un texto de esas páginas (o de `staffProgram.js`), actualiza su diccionario.** Panel: entrada, pasos de cuenta, menú, páginas de creador/staff y botones comunes; moderación y administración siguen en español. Botón `[data-lang-toggle]` en la barra del panel.
- `site/js/nav.js`: botón ☰ y menú lateral en ≤ 900 px (secciones de la página + Inicio, Creadores, Staff, Discord, Mi panel + idioma). Se carga en portada, `/creadores/` y `/staff/` (en `/staff/` vía `scripts/build-staff-page.mjs`).
- Métricas: `site/js/track.js` (sendBeacon a `POST /api/t`: vistas, clics `data-track`, secciones `data-section`, scroll, tiempo activo, errores de JS, fallos de la API, embudo del huevo con `SE_TRACK`) + espejo de nginx (`mirror /_se_hit` → `/api/_hit`, también bots sin JS; la API descarta lo que llega por Traefik). Tablas `web_sessions`, `web_events`, `web_hits` (limpieza automática). Panel → Administración → **Métricas de la página** (`GET /api/admin/web`, solo admin). Sin IP en claro ni cookies.
- Premios pendientes (2026-12-08): `GET /api/admin/pending` (motivo: juego sin Ancestral publicado, nivel bajo, desconectado…) y `POST /api/admin/reward/resend` (`ids` o `allPending`): copia nueva `source='admin'` y la vieja pasa a `resent` (sin duplicar). Límite diario público en `GET /api/odds`.
- Panel → **Prueba tu suerte** ya no es un iframe: se arma en `panel.js` (`adminLuck`) con las mismas tarjetas que el resto. `/admin/` sigue funcionando con contraseña.

## Probar en local

```bash
cd site && python3 -m http.server 8080   # los __SITE_URL__ quedan sin reemplazar, es normal
```

## Reportes, historial, invitaciones y borradores (2026-12-11)

- **Reportes con seguimiento** (`api/src/reports.js`): botón 🚩 del juego (`POST /api/game/report`, `ReportService` en el juego) y `;Report`. Un caso por jugador abierto (`report_cases`) con trazabilidad (`report_events`), credibilidad de reportantes (`report_warnings`), horario de conexión (`player_sessions`, lo llena `gamePull`) y «Unirme a su servidor». Helper opina/sigue; Moderator Jr+ da el veredicto. Válido → `rewards.kind='report'` pack `reward` (5 huevos al buzón); falso → pack `warning`. Discord: un mensaje por caso que se edita (`syncCaseMessage`) + aviso `report_online` si está conectado y sin respuesta (`sweepReportAlerts`, cada minuto). Las categorías tienen que coincidir con `ReportServiceConfig.Categories` del juego. Detalle: `contexto/juego/sistemas/reportes.md` del proyecto.
- **Historial** (`api/src/history.js`, `GET /api/mod/history`): todo lo enviado con estado, búsqueda y páginas (panel → Staff → Historial).
- **Invitaciones al staff** (`api/src/invites.js`): enlace `/creadores/panel/?invitacion=…` de un solo uso; el panel guarda el token en `localStorage` (`se-invite`) para después del login.
- **Borradores**: todo `<form>` del panel guarda lo escrito en `localStorage` (`se-draft:<página>#<n>` o `data-draft-key`) y se borra al enviar bien (`act`). Para formularios nuevos no hay que hacer nada; para estado propio usar `keepDraft(form, clave, { get, set })`. Páginas `admin-*` no guardan borrador.
- **Límites de formularios**: usar `formGate(limiter, clave)` y llamar a la función que devuelve solo cuando el envío salió bien. El 429 trae `retryAfter`.

## Dance Zone: show del live de TikTok (2026-12-15)

- API: `api/src/dance.js` (máquina de estados: fila, rondas, puntos, DJ, premio kind `dance`), `danceTiktok.js` (live con `tiktok-live-connector`, **única dependencia de la API**: `npm ci` en el Dockerfile; `EULER_API_KEY` opcional) y `danceRoutes.js` (rutas `/api/dance/*` con SSE, `/api/mod/dance*` solo admin, `/api/game/dance/poll|loaded` con `X-Game-Key`). Pruebas: `test/dance.test.js`.
- Íconos reales de los regalos: `api/src/danceGifts.js` (lista pública de TikTok, guardada en `MEDIA_DIR/dance/gifts/`, servida en `/api/dance/gift/<id>`).
- Páginas: `site/dance/` (pantallas para TikTok LIVE Studio, fondo transparente: `?view=top|queue|alerts|feed|audio|all&k=<clave>`; `core.js` = SSE, música sincronizada con el reloj de la PC, efectos de sonido sintetizados y confeti) y `site/dance/control/` (control del dueño, misma sesión de Discord). Entrada en el panel: Administración → Dance Zone (live).
- 2026-12-15 noche: control en pestañas, cámara del juego (`camera`/`camCue` en el estado, la mueve `DanceLiveClient`), métricas permanentes (`dance_player_stats`, `dance_donor_stats`, `dance_gift_log`, `dance_sessions`, `GET /api/mod/dance/stats`) y reproductor de música con Web Audio (`core.js`, volumen igualado, `?debug=1`).
- 2026-12-16: narrador `api/src/danceVoice.js` (Edge-TTS, voz Gonzalo, firma Sec-MS-GEC v2; `DANCE_VOICE=off`; dependencia `ws`), modo maniquí (`vacateMode`), golpes de la música (`beats`, los mide el control), director `cine`, recarga sola de las pantallas.
- CSP: `img-src` admite las fotos de TikTok (`*.tiktokcdn*.com`, `*.ibyteimg.com`).
- Detalle y lista de comprobación: `docs/sistemas/dance-zone.md` del proyecto.

## Changelog (2026-12-11)

- `site/changelog/` (página pública, `GET /api/changelog`) + `api/src/changelog.js`. Fuentes: el juego (`POST /api/game/version`, script `ChangelogReporter` + `ChangelogNotes` en cada place) y los PR fusionados (paso de `deploy.yml` → `docker exec -i skyeggs-api node src/changelog-post.js`). Anuncio en Discord en `DISCORD_CHANGELOG_CHANNEL` (inglés, botones `cl:es|en:<id>` responden en privado). Admin: `/api/mod/changelog`, `/edit`, `/resend`.
- **Todo PR lleva el bloque `<!-- changelog {...} -->`** de `.github/pull_request_template.md` (en/es, para jugadores; `bump` major|minor|patch). Sin bloque se usan el título y las viñetas.
- Historial previo en `api/src/changelog-history.json` (se importa al arrancar, una vez por id) y cola de Discord de a un mensaje (`drainChangelogQueue`).
- **Regla del dueño (2026-12-16): todo cambio sale SIEMPRE en la web y en Discord**, aunque se junten varios antes de publicar. La API no pierde nada: mismo `Id` con ítems nuevos en el mismo place → entrada nueva `<Id>#v<versión>` solo con lo nuevo; otro place con el mismo `Id` → suma sus ítems a la entrada; sin notas → entrada genérica que también se anuncia; PR sin notas → sus commits (los manda `deploy.yml`).
- Corregir entradas ya publicadas: añadir un objeto con `key` nueva a `api/src/changelog-fixes.json` (notas por `notesId`, o juntar una genérica con `genericPlace`/`genericVersion`/`mergeInto`); se aplica una vez al arrancar y edita o publica el mensaje de Discord.
- Detalle y reglas: `docs/comunidad/changelog.md` del proyecto.

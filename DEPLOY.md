# Despliegue de la página de Sky Eggs

La página es estática (HTML, CSS y JS sin compilación) y se sirve con **nginx dentro de Docker**, detrás de **Traefik** con HTTPS automático. GitHub Actions construye la imagen, la publica en GHCR y actualiza el servidor por SSH en cada push a `main`.

```
push a main ──> GitHub Actions ──> imagen en ghcr.io/josephrioshenao/skyeggspage
                                    └─ SSH al servidor ─> git pull + docker compose pull + up -d
```

## Dominios

| Dominio | Qué hace |
|---|---|
| `skyeggs.pro` | Dominio principal (canonical, sitemap, Open Graph) |
| `www.skyeggs.pro` | Redirige 301 a `https://skyeggs.pro` |
| `huevosdelcielo.pro` y `www.huevosdelcielo.pro` | Redirigen 301 a `https://skyeggs.pro` |

Los cuatro apuntan a `173.249.60.5`. Traefik pide certificados para todos.

## 1. Requisitos del servidor

- Linux con Docker Engine y el plugin `docker compose` (v2).
- Puertos 80 y 443 abiertos.
- El dominio (y `www.` si se quiere) apuntando a la IP del servidor con registros **A/AAAA**.

## 2. Instalación inicial en el servidor

```bash
sudo mkdir -p /opt/skyeggspage && sudo chown "$USER" /opt/skyeggspage
git clone https://github.com/JosephRiosHenao/SkyEggsPage.git /opt/skyeggspage
cd /opt/skyeggspage
cp .env.example .env
nano .env            # ya trae DOMAIN=skyeggs.pro y ALT_DOMAIN=huevosdelcielo.pro; revisa lo de Traefik
```

### ¿Ya hay un Traefik corriendo?

Mira la red y el certresolver que usa:

```bash
docker ps --filter name=traefik
docker network ls                    # red de Traefik -> TRAEFIK_NETWORK
docker inspect traefik | grep -iE "certresolver|entrypoints"   # -> TRAEFIK_CERTRESOLVER / TRAEFIK_ENTRYPOINT
```

Ajusta esos valores en `.env` y salta al paso 3.

### Si NO hay Traefik

```bash
docker network create traefik
docker compose -f docker-compose.traefik.yml up -d   # usa ACME_EMAIL del .env
```

## 3. Primer arranque

Opción A, construir en el servidor (no necesita GHCR):

```bash
docker compose up -d --build
```

Opción B, usar la imagen publicada por Actions (si el paquete de GHCR es privado, haz `docker login ghcr.io` con un token con `read:packages`):

```bash
docker compose pull && docker compose up -d --no-build
```

Comprueba:

```bash
docker compose ps
curl -I https://skyeggs.pro
curl -I https://huevosdelcielo.pro   # debe responder 301 hacia skyeggs.pro
```

## 4. Configurar GitHub Actions (despliegue automático)

En GitHub: **Settings → Secrets and variables → Actions**.

**Variables** (pestaña *Variables*):

| Nombre | Valor |
|---|---|
| `SITE_URL` | `https://skyeggs.pro` (opcional: ya es el valor por defecto) |
| `DEPLOY_ENABLED` | `true` (actívalo cuando el servidor ya esté listo) |
| `DEPLOY_PATH` | `/opt/skyeggspage` (opcional, ese es el valor por defecto) |

**Secrets** (pestaña *Secrets*):

| Nombre | Valor |
|---|---|
| `SSH_HOST` | IP o dominio del servidor |
| `SSH_USER` | usuario con permiso para usar Docker |
| `SSH_KEY` | clave privada SSH (el servidor debe tener la pública en `~/.ssh/authorized_keys`) |
| `SSH_PORT` | opcional, por defecto 22 |

Crear una clave solo para el despliegue:

```bash
ssh-keygen -t ed25519 -f skyeggs_deploy -N "" -C "github-actions-skyeggs"
# en el servidor:
cat skyeggs_deploy.pub >> ~/.ssh/authorized_keys
# el contenido de skyeggs_deploy (privada) va al secret SSH_KEY
```

El job `deploy` usa el environment `production`; GitHub lo crea solo en la primera ejecución (ahí puedes exigir aprobación manual si quieres).

## 5. Cambiar de dominio

1. Cambia `DOMAIN` en `.env` del servidor.
2. Cambia la variable `SITE_URL` en GitHub.
3. Lanza el workflow (push o *Run workflow*). Traefik pide el certificado nuevo solo.

## 6. API de "Prueba tu suerte" y panel /admin

Contenedor `skyeggs-api` (Node + SQLite en el volumen `skyeggs-data`). Traefik le manda todo lo que empieza por `/api/`; lo demás sigue yendo a nginx. Hace el sorteo, guarda los premios, da los códigos y sirve los datos del panel `https://skyeggs.pro/admin/`.

### Primera vez (en el servidor)

```bash
cd /opt/skyeggspage
git pull
# 1) clave compartida con el juego
echo "GAME_KEY=$(openssl rand -hex 32)" >> .env
# 2) hash de la contraseña del panel (te la pide; mínimo 12 caracteres)
docker compose build skyeggs-api
docker compose run --rm --no-deps skyeggs-api node --disable-warning=ExperimentalWarning src/hash-password.js
#    copia la línea scrypt:... y ponla en .env como ADMIN_PASSWORD_HASH=scrypt:...
nano .env            # revisa ADMIN_USER, ADMIN_PASSWORD_HASH, límites y MIN_LEVEL
docker compose up -d skyeggs-api
curl -s https://skyeggs.pro/api/health      # {"ok":true}
```

3) En Roblox: **Creator Dashboard → Huevos del cielo → Secrets → Create Secret**, nombre `SkyEggsWeb`, valor = el mismo `GAME_KEY`, dominio permitido `skyeggs.pro`. Y en Studio, **Game Settings → Security → Allow HTTP Requests** activado (y publicado).

Mientras `.env` no tenga `GAME_KEY` y `ADMIN_PASSWORD_HASH`, el despliegue automático no levanta la API (la página sigue funcionando; el huevo muestra "No pudimos abrir el huevo").

### Variables

| Variable | Qué hace | Por defecto |
|---|---|---|
| `GAME_KEY` | Secreto que manda el juego en `X-Game-Key` | (obligatoria, ≥ 32 caracteres) |
| `ADMIN_USER` / `ADMIN_PASSWORD_HASH` | Login del panel | `admin` / (obligatoria) |
| `MAX_MYTHIC_PER_DAY` / `MAX_LEGENDARY_PER_DAY` | Premios que cada cuenta puede cobrar al día (hora de Colombia) | 5 / 5 |
| `MIN_LEVEL` | Nivel mínimo en el juego para recibir premios (quedan guardados hasta llegar) | 10 |
| `CODE_TTL_HOURS` | Horas que dura un código sin canjear | 72 |

### Acciones del panel

- **Generar códigos** míticos o legendarios (1–50, vencen en 1–30 días). Son de un solo uso, **no piden nivel ni cuentan para el tope diario** (pensados para sorteos). Se listan con su estado (activo, canjeado por quién, vencido).
- **Enviar regalo**: buscar al jugador por usuario o nombre visible y mandarle 1–10 tiradas de mascota de cualquier rareza. Llega al buzón como "Sky Eggs Team" (categoría Admin), aunque no tenga el nivel mínimo y sin gastar su tope. Cada acción queda en `docker logs skyeggs-api` (`[admin] …`).
- El juego necesita la versión de `WebRewardService` con `Config.AdminMail` y las 6 rarezas (publicar el place).

### Seguridad

- El resultado lo decide el servidor (`crypto.randomInt`); la página solo anima. Cambiar el JS no da premios.
- Los premios van siempre a la cuenta elegida, con tope diario por cuenta (también para los códigos, que se cuentan al canjear).
- El juego solo recibe "userId + rareza"; el premio real (tirada de mascota de esa rareza) lo arma el juego y lo valida el MailService.
- Endpoints del juego protegidos con `GAME_KEY` (comparación en tiempo constante). Panel con contraseña scrypt, cookie `HttpOnly; Secure; SameSite=Strict`, 5 intentos cada 15 min por IP.
- Si un día se pone Cloudflare delante, cambia `IP_HEADER` a `cf-connecting-ip` para que el límite por IP siga funcionando.

### Copia de seguridad

```bash
docker run --rm -v skyeggspage_skyeggs-data:/data -v "$PWD":/out alpine sh -c 'cp /data/skyeggs.db /out/skyeggs-$(date +%F).db'
```

## 7. Programa de creadores (login con Discord)

Página pública `https://skyeggs.pro/creadores/` y panel `https://skyeggs.pro/creadores/panel/`. Los roles salen del servidor de Discord de Sky Eggs: admin `1560889139375898775`, moderador `1563742282392543312`, creador `1561051688125730897`. Para leer los roles no hace falta bot (permiso `guilds.members.read` del propio usuario al entrar); el bot solo se usa, si lo configuras, para **poner y quitar** roles solo (ver abajo).

### Crear la aplicación de Discord (una vez)

1. Entra a https://discord.com/developers/applications → **New Application** (nombre: "Sky Eggs Creadores").
2. **OAuth2** → copia **Client ID** y pulsa **Reset Secret** para copiar el **Client Secret**.
3. En **OAuth2 → Redirects** agrega exactamente: `https://skyeggs.pro/api/auth/discord/callback`
4. En Discord: Ajustes de usuario → Avanzado → **Modo desarrollador**. Clic derecho en el servidor de Sky Eggs → **Copiar ID del servidor**.
5. (Opcional) En un canal privado de moderadores: Editar canal → Integraciones → **Webhooks** → Nuevo webhook → Copiar URL.

### En el servidor

```bash
cd /opt/skyeggspage
nano .env      # DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, DISCORD_GUILD_ID y, si quieres, DISCORD_WEBHOOK_URL
docker compose up -d skyeggs-api
```

Prueba: abre `https://skyeggs.pro/creadores/panel/`, entra con Discord y comprueba que salen tus insignias (Admin). Si dice "El login con Discord todavía no está configurado", falta alguna de las tres primeras variables.

### Roles de Discord automáticos (opcional, con el bot)

Sin librerías: la API usa la REST de Discord (`PUT/DELETE /guilds/{servidor}/members/{usuario}/roles/{rol}`).

1. En la misma aplicación de Discord → **Bot** → **Reset Token** y copia el token (nunca lo pegues en un chat ni en el repo).
2. **OAuth2 → URL Generator**: marca `bot` y el permiso **Manage Roles**; abre la URL e invita el bot al servidor de Sky Eggs.
3. En Ajustes del servidor → **Roles**, arrastra el rol del bot **por encima** de Content Creator y de los roles de rango (si queda debajo, Discord responde 403).
4. Hoy hay un solo rol (Content Creator `1561051688125730897`) para todos los niveles: no hace falta nada más. Solo si algún día creas un rol por nivel, copia sus IDs.
5. En `.env`: `DISCORD_BOT_TOKEN=…` y, si los creaste, `DISCORD_ROLE_CREATOR_ACTIVE/VIRAL/STAR/ELITE`. `docker compose up -d skyeggs-api`.

6. Para el staff, en la pestaña **Bot** activa **Server Members Intent** (la página lee cada 30 min quién tiene los roles Helper / Moderator Jr / Moderator para detectar al staff antiguo).

Prueba: panel → Administración → **Bot de Discord** → "Comprobar" (opcional: el ID de Discord de un usuario). Revisa token, servidor, permiso **Gestionar roles**, que cada rol exista y que el rol del bot esté por encima. Cada cambio queda en el Registro ("actualizó los roles de Discord de…" o el error, ya explicado).

Errores típicos al poner un rol:

| Respuesta | Qué significa | Arreglo |
|---|---|---|
| `404` código 10004 | El bot no está en el servidor (o `DISCORD_GUILD_ID` está mal) | Invitar el bot con la URL del paso 2 |
| `404` código 10007 | Ese usuario ya no está en el servidor | Nada: vuelve a ponerse cuando entre y lo cambies |
| `404` código 10011 | El ID del rol no existe | Corregir el ID en `.env` |
| `403` código 50013 | Falta «Gestionar roles» o el rol del bot está debajo | Paso 2 y 3 |
| `401` | Token inválido | Reset Token y actualizar `.env` |

### Cómo funciona

- **Aspirante** (sin rol): llena la solicitud. **Moderador**: la revisa, contacta, aprueba o rechaza. Al aprobar, el juego recibe solo el rango **Creator** (tag + permisos de HD Admin) y un correo de bienvenida; con el bot, también el rol de Discord.
- **Rangos automáticos** (`api/src/lifecycle.js`, cada 15 min y al aprobar evidencias): Activo 3.000, Viral 3.500, Estrella 4.500 y Elite 5.000 vistas aprobadas en la semana. Si una semana entera no sube ningún video, vuelve a Creator; con **2 semanas seguidas** sin videos sale del programa (rango del juego `None`, rol de Discord quitado, solicitud marcada `removed`: tiene que volver a aplicar). Aviso al buzón 3 días antes; los cambios se aplican 24 h después del domingo. Rechazar una solicitud también quita el rango del juego y el rol de Discord si los tenía. Los packs ya no suben el rango.
- **Creadores antiguos**: el juego manda el nivel de creador de cada jugador en `/game/pull`. Si tiene rango pero no está aprobado en la página, recibe un aviso al buzón y tiene 3 días para aplicar (sin pasar del 1 de enero de 2027). Si no aplica, o lo rechazan, pierde el rango al entrar al juego. Pestaña "Creadores antiguos" en Moderación.
- **Avisos al buzón**: kind `notice` (texto en `WebRewardServiceConfig.CreatorNotices` del juego) y cambios de rango kind `tierset`. Pestaña "Avisos" en Moderación.
- **Creador**: su cuenta de Roblox se elige de la lista de jugadores que ya entraron a Sky Eggs (si no aparece, tiene que jugar primero) y el moderador la confirma al aprobar la solicitud, sube evidencias (enlace + captura opcional), ve sus metas y reclama **1 pack por semana** (hasta 3 días después del domingo) y **1 por mes** (hasta 5 días después). El juego entrega el pack al buzón con `CreatorService.SendReward` (mismo id `cr-<periodo>-<userId>`: no se duplica con `;CreatorReward`).
- **Bono de Robux** (≥ 10.000 vistas, 100 R$ por cada 10.000, máx. 1.000 por video): moderador → admin (persona distinta) → el admin paga por el grupo y marca "Pagado".
- **Pedido especial** (≥ 100.000 vistas aprobadas en el mes): solo el admin lo resuelve.
- Cada acción de staff queda en `audit` con nombre, rol, hora y detalles (pestaña Registro).
- Las capturas se guardan en el volumen (`/data/uploads`) y solo las ven su dueño y el staff.
- Packs y niveles: `api/src/program.js`. Deben coincidir con `CreatorServiceConfig.Packs` del juego.
- **Vistas automáticas** (`api/src/views.js`): la imagen trae **yt-dlp** (en `/opt/ytdlp`, se actualiza solo cada día). Lee YouTube, TikTok, Twitch y Kick sin claves y refresca cada `VIEWS_REFRESH_HOURS` (6) mientras el video cuente para un reclamo. Solo se consultan esos dominios por https (sin extractor genérico). Si YouTube bloquea la IP del VPS, `YOUTUBE_API_KEY` (gratis) sirve de respaldo. `VIEWS_AUTO=false` lo apaga. Para ver qué pasa: `docker logs skyeggs-api | grep views`.

## 8. Programa de staff (Helper, Moderator Jr, Moderator)

Página pública: `/staff/` (generada con `node scripts/build-staff-page.mjs` desde `api/src/staffProgram.js`; vuelve a generarla si cambias rangos, comandos o tareas). Panel: `/creadores/panel/` con barra lateral.

- **Entrar**: el aspirante entra con Discord, elige su cuenta de Roblox (tiene que haber jugado) y responde el formulario de Helper. Un **Moderator** (o el Admin) lo aprueba: el juego recibe `staffset` (etiqueta HELPER + rol de HD Admin) y un correo; con el bot, el rol de Discord.
- **Ascensos**: Helper → Moderator Jr lo aprueba un Moderator o el Admin; Moderator Jr → Moderator **solo el Admin**. Todo pasa por `audit()`.
- **Staff antiguo**: no llena formulario; vincula su Roblox antes de `STAFF_LINK_DEADLINE` (1/12/2026). Si el juego ya lo vio con su etiqueta, se confirma solo; si no, lo confirma un Moderator. Después de la fecha: al entrar al juego pierde la etiqueta y, con el bot + Server Members Intent, el rol de Discord.
- **Tareas mensuales** (tabla en `/staff/`):
  - se miden solas: semanas con la cuota cumplida, horas con `;Duty`, días activos, acciones de moderación y revisiones en el panel;
  - con evidencias que aprueba un rango superior: ayudas, invitaciones y eventos.
- **Ajustes del staff** (panel → Administración → Ajustes del staff, solo el Admin; se guardan en la base de datos y quedan en el Registro):
  - metas por rango;
  - cuota semanal;
  - actividad en Discord;
  - requisitos de ascenso;
  - faltas, avisos y excusas.
  - Las variables `STAFF_*` son solo los valores iniciales.
- **Cuota semanal**: juego activo + crédito de Discord ≥ horas del rango, y el juego ≥ el mínimo del rango.
  - Por defecto: Helper 5 h (mín. 2 en el juego), Moderator Jr 4 h (1,5), Moderator 3 h (1).
  - No hay `;Duty`: cuenta todo el tiempo conectado menos el AFK. AFK = 3 min sin moverse, sin escribir y sin usar comandos (`StaffActivity` en el juego).
- **Tareas**: cada una tiene, por rango, una cuota **obligatoria** (`min`) y una meta **opcional** (`goal`).
  - Las obligatorias mantienen el rango.
  - Las metas dan el **desempeño** (%) que se pide para ascender.
  - Sanciones, revisiones, invitaciones, eventos y bugs son solo opcionales.
- **Bajada de rango**: con 2 meses seguidos sin las cuotas obligatorias (y sin excusa aprobada en los 5 días de plazo), baja un rango (Moderator → Moderator Jr → Helper → fuera).
- **Anuncios en Discord** (`api/src/announce.js`): el bot escribe en `DISCORD_ANNOUNCE_CHANNEL` (por defecto `1565510042851999834`) y menciona al rango que corresponde.
- **Tarjetas de revisión** (`api/src/reviews.js`): solicitudes, vinculaciones, evidencias y excusas de creadores y staff se publican en ese mismo canal con contexto (progreso del mes, faltas, nivel, última conexión, seguidores, vistas leídas) y quién puede resolverlas. Botones: 🧭 Abrir en el panel, enlace del caso, 🎮 Perfil de Roblox, ✅ Aprobar / ✖️ Rechazar (abren un formulario y aplican las mismas reglas de rango que el panel), 👀 Lo reviso yo / Liberar y 🔎 Ver detalles (solo staff). Al resolverse, en Discord o en el panel, la tarjeta se edita sola con quién, cuándo y cuánto tardó. Cada 10 min se cierran las tarjetas cuyo caso ya no está pendiente. Requiere el bot con permiso para editar sus mensajes y la URL de interacciones configurada (la misma de videos y huevos). Para usar los botones hay que haber entrado al panel con Discord y tener Roblox vinculado.
  - Avisos: solicitudes y videos de creadores, bonos, solicitudes de Helper, excusas, ascensos, reportes del juego, bienvenidas y el recordatorio de vincular.
  - Cada aviso se activa o desactiva y elige a quién mencionar en Ajustes. Las menciones del mismo aviso se espacian 30 min.
  - El bot necesita «Enviar mensajes» y poder mencionar esos roles.
- **Carrusel público** en `/staff/` (`GET /api/staff/public`): foto, rango, conectado, «Unirme a su servidor» (`games/start?placeId=…&gameInstanceId=…`). Cada miembro puede ocultarse desde su panel.
- **Actividad en Discord**:
  1. El Admin elige los canales (IDs).
  2. Cada 5 min el bot lee quién escribió y cuándo (`GET /channels/{id}/messages?after=`). Nunca lee el texto, así que no hace falta Message Content Intent.
  3. Necesita **Ver canal** y **Leer el historial de mensajes** en esos canales.
  4. Cada ventana de 5 min con un mensaje suma 5 min, con un tope diario.
- **Excusas**: el miembro excusa una semana o un mes (actual o anterior) y la revisa un rango superior.
  - Si la aprueban: la semana cuenta como cumplida, o el mes no suma falta.
  - Al llegar al tope de faltas, sale después de `excuseDays` (5) si no tiene una excusa aprobada o en revisión. Le llega el aviso `staff_removal_warning` al buzón.
- **Ascenso**: el propio miembro solo lo pide si cumple los requisitos (días en el rango, % del mes, meses cumplidos seguidos). Un rango superior puede proponerlo igual.
- **Inicio del panel**: pendientes por prioridad (urgente / importante / cuando puedas) y accesos rápidos según el rol (`GET /api/home`).
- **Reportes**: cualquier jugador usa `;Report <jugador> <motivo>` en el juego → `/api/game/staff/report` → panel "Reportes del juego".
- **Métricas**: "Equipo y métricas" muestra quién está conectado, última vez, horas, progreso y la cobertura por hora (jugadores vs minutos de staff).

## 9. Bot de Discord: videos aprobados, alertas de huevos y botones (2026-11-24)

El bot (mismo `DISCORD_BOT_TOKEN`) ahora también:

- **Anuncia cada video o directo aprobado** en `DISCORD_VIDEO_CHANNEL` (por defecto `1560771030228799510`), compacto y en inglés: creador con su foto, título, "red · vistas · fecha" y la miniatura (en TikTok se pide a tikwm.com al publicar/editar, porque sus enlaces vencen). Botones: *▶️ Watch*, *❤️ Like* (contador), *📺 More from…* (respuesta privada en el idioma de cada persona), *🔔 Video alerts on/off* (si pones `DISCORD_ROLE_VIDEO_PING`) y *🎮 Play Sky Eggs*.
- **Publica las alertas de huevos ABSURDOS** en `DISCORD_EGG_CHANNEL` (por defecto `1567675436681662604`) con ping a `DISCORD_ROLE_EGG_PING`, compactas y en inglés (Discord no deja mostrar un texto distinto a cada persona; las respuestas de los botones sí salen en su idioma): huevo, rareza, peso, isla, jugadores del servidor y hace cuánto, con el ícono del huevo dentro del mensaje. Botones: *🚪 Join* (cuenta a los que van y mira en ese momento si hay espacio en el servidor: da el enlace en privado o dice "lleno") y *🔔 Egg Ping on/off*. Cuando alguien lo agarra: "✅ Grabbed by X". Reemplaza al webhook del Worker de Cloudflare (que queda de respaldo si el juego no tiene el Secret `SkyEggsWeb`).
- En el panel → *Bot de Discord* cada alerta y cada video tiene **Reenviar** (borra el mensaje anterior y lo publica con el formato actual) para probar cambios.
- Pone sola el rol de creador o de staff a quien fue **aprobado antes de unirse al servidor** (revisa cada 10 min y al entrar al panel).

Pasos:

1. **Botones**: Developer Portal → tu app → *General Information* → copia **Public Key** en `DISCORD_PUBLIC_KEY` del `.env`, reinicia (`docker compose up -d`) y después pon en **Interactions Endpoint URL** `https://skyeggs.pro/api/discord/interactions` y guarda (Discord la prueba en ese momento; si falla, revisa que la API ya tenga la clave).
2. **Permisos del bot** en los dos canales: Ver canal, Enviar mensajes, Insertar enlaces, Adjuntar archivos, Añadir reacciones y Leer el historial. Para los botones de avisos, *Gestionar roles* con su rol **por encima** de @Egg Ping (y del rol de avisos de videos).
3. Opcional: `DISCORD_ROLE_VIDEO_PING` (un rol para avisar de videos nuevos) y `DISCORD_EGG_LANG` (`es` por defecto).
4. **Imágenes del juego** (`MEDIA_DIR`, por defecto `/data/media`, en el mismo volumen): cada servidor del juego manda su catálogo al arrancar y la API guarda los íconos de huevos y mascotas; quedan en `GET /api/catalog` y `/api/media/asset/<id>`. Sin clave se usan las miniaturas públicas de Roblox. Si salen como "imagen privada", crea en Creator Hub una **API key de tu cuenta** (no del grupo: Roblox no deja usar este permiso con claves de grupo) con **Legacy Asset → legacy-asset:manage**, restringida a la IP `173.249.60.5`, y ponla en `ROBLOX_API_KEY`. Luego, en el panel → *Bot de Discord* → *Volver a bajar las imágenes*.
5. **Publicar el place principal** (EggAlertLogger y WebRewardService cambiaron: alertas a la API y catálogo).
6. Comprueba en el panel → *Bot de Discord* → *Anuncios, alertas y botones* (estado, *Probar alerta de huevo*, últimos anuncios).

### Portal de Krampus en un solo mensaje y re-vinculación de Discord (2026-12-02)

- **Portal de Krampus**: en el canal de huevos hay **un solo mensaje** del portal que se edita (pronto → abierto → cierra pronto → cerrado, con las horas en `<t:…:R>` que se mueven solas). Como Discord no notifica las ediciones, al **abrir** el mensaje se vuelve a publicar con ping a @Egg Ping y se borra el anterior; así el canal siempre tiene un único mensaje de Krampus. Con `EVENT_PORTAL_PING=false` en el `.env` todo es edición pura (sin ping y sin mensajes nuevos). La primera vez borra los mensajes sueltos de la versión anterior. Sin cambios en el juego.
- **Re-vincular el Discord de alguien** (solo admin): panel → Administración → **Re-vincular Discord**. Elige la cuenta, genera el enlace (vence en 6 h–7 días, un solo uso) y mándaselo en privado. La persona lo abre, elige su Discord nuevo y se le mueve todo (creador o staff, rango, evidencias, bonos, su cuenta de Roblox y el rol de moderador). El bot (necesita `DISCORD_BOT_TOKEN`) quita los roles de la cuenta vieja y los pone en la nueva; si la nueva aún no está en el servidor, los de creador y staff se ponen solos al unirse (el de moderador se avisa en el Registro para ponerlo a mano). Sin variables nuevas.

## 9b. Changelog (2026-12-11)

- Nada que instalar: el despliegue manda los PR fusionados a la API con el `GAME_KEY` del contenedor. Opcional `DISCORD_CHANGELOG_CHANNEL` (por defecto `1560770243155202080`).
- El bot necesita en ese canal: ver canal, enviar mensajes e insertar enlaces. Los botones 🇪🇸/🇺🇸 usan el mismo Interactions Endpoint URL.
- El juego avisa solo con el script `ChangelogReporter` (Secret `SkyEggsWeb`); la primera versión que ve de cada place no se anuncia.

## 10. Idioma por país y métricas de la página (2026-12-08)

- No hace falta configurar nada: con el despliegue normal la página detecta el país por la IP (`GEO_LOOKUP_URL`, por defecto `https://api.country.is/`, sin clave; con `GEO_LOOKUP_URL=off` se usa solo el idioma del navegador).
- Las métricas salen solas: el navegador manda eventos a `/api/t` y nginx copia cada página pedida a la API (`mirror` en `docker/nginx.conf`, resuelve `skyeggs-api` con el DNS de Docker `127.0.0.11`; si la API no está, la página no se entera). Los dos contenedores tienen que estar en la misma red (`traefik`), como ya están.
- Se ven en el panel → Administración → **Métricas de la página** (rol admin de Discord o la contraseña de `/admin/`).
- Nuevo en `.env` (opcional): `MAX_ANCESTRAL_PER_DAY` (2) y `GEO_LOOKUP_URL`.

## Problemas comunes

- **Certificado no se emite:** el DNS aún no apunta al servidor o el puerto 80 está cerrado (el reto HTTP de Let's Encrypt lo necesita).
- **404 de Traefik:** el contenedor no está en la red de Traefik (`TRAEFIK_NETWORK`) o el entrypoint/certresolver no coinciden con los de tu Traefik.
- **`denied` al hacer pull:** el paquete de GHCR es privado; el workflow ya inicia sesión al desplegar, pero para un pull manual usa `docker login ghcr.io`.
- **Canonical u Open Graph con otro dominio:** revisa la variable `SITE_URL` en GitHub (o `DOMAIN` en `.env` si construyes en el servidor).

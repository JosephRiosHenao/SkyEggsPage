// Textos comunes a todas las páginas (carruseles, pie, menú). Español → inglés. Ver /js/i18n.js.
window.SE && window.SE.addDict({
  "Saltar al contenido": "Skip to content", "Sky Eggs, inicio": "Sky Eggs, home", "Principal": "Main", "Mi panel": "My panel",
  "Nuestros creadores": "Our creators", "Ellos graban Sky Eggs. ¡Síguelos en sus redes!": "They make Sky Eggs videos. Follow them!",
  "en el programa": "in the program", "Ver creadores anteriores": "See previous creators", "Ver más creadores": "See more creators",
  "Creadores de contenido de Sky Eggs": "Sky Eggs content creators", "Perfil de Roblox": "Roblox profile",
  "Nuestro staff": "Our staff", "Ellos cuidan las islas. Si alguno está conectado, ¡entra a su servidor!": "They look after the islands. If one is online, join their server!",
  "conectados ahora": "online now", "Ver staff anterior": "See previous staff", "Ver más staff": "See more staff",
  "● Conectado ahora": "● Online now", "Sin conexión": "Offline", "Visto hoy": "Seen today", "Visto esta semana": "Seen this week",
  "Hace tiempo que no entra": "Hasn't been on in a while", "Unirme a su servidor": "Join their server", "Jugar Sky Eggs": "Play Sky Eggs",
  "Volver a Sky Eggs": "Back to Sky Eggs", "Programa de creadores": "Creator program", "Programa de staff": "Staff program",
  "Sky Eggs (Huevos del cielo) es un juego creado en Roblox. Esta página no está afiliada a Roblox Corporation ni a Discord Inc.":
    "Sky Eggs is a game made on Roblox. This page is not affiliated with Roblox Corporation or Discord Inc.",
  "Jugar gratis en Roblox": "Play free on Roblox", "Unirme al Discord": "Join the Discord", "Entrar al Discord": "Join the Discord",
});
window.SE && window.SE.addPatterns([
  [/^(.+) en (YouTube|TikTok|Twitch|Kick|Instagram|Facebook|Otra), ([\d.,]+\s*\w*) seguidores$/, (_, n, p, f) => `${n} on ${p}, ${f} followers`],
  [/^(.+) en (YouTube|TikTok|Twitch|Kick|Instagram|Facebook|Otra)$/, (_, n, p) => `${n} on ${p}`],
  [/^Unirme al servidor de (.+) en Sky Eggs$/, (_, n) => `Join ${n}'s server in Sky Eggs`],
]);

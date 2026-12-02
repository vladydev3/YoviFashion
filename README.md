# Catálogo de la tienda

Catálogo de una tienda física en Regla, La Habana. El sitio usa Astro 7 en salida estática, Vite 8, Tailwind 4, TypeScript y Supabase.

## Alcance de esta entrega

- Catálogo público con búsqueda, filtros, ordenación y páginas de 24 productos. La URL conserva la consulta al abrir una ficha o navegar con atrás y adelante.
- Fichas con galería, selección de variantes, disponibilidad vigente y avisos para agotados y retirados. Los metadatos y el sitemap se generan a partir de la publicación.
- Migración inicial con categorías, datos del negocio, borradores y autorización para una sola cuenta administrativa.
- Inicio de sesión por alias, contraseña y Turnstile. El panel permite buscar y filtrar productos, crear y editar borradores y eliminar definitivamente productos desde su editor previa confirmación.
- Variantes con talla y color, orden editable y disponibilidad inmediata. Los cambios de atributos conservan las identidades históricas. Retirar o restablecer un producto se guarda por separado del borrador.
- Fotografías desde el editor de un borrador guardado. El navegador genera el detalle y la miniatura WebP, los sube a Supabase Storage y guarda las referencias juntas con el borrador. La primera fotografía es la portada.
- Administración de categorías de dos niveles y borrador de los datos del negocio, contactos, mapas y horario. Las revisiones protegen las ediciones hechas desde otra sesión.
- Publicación local con validación de borradores, snapshot congelado, compilación de fichas y limpieza de fotografías sin referencias; en producción, el botón inicia el despliegue automático y su conciliación.
- Vista previa local de publicaciones con una base Supabase remota mediante `npm run snapshot:remote`.
- Quedan pendientes configurar y verificar los proveedores de Cloudflare Pages y Supabase para producción, además del envío y moderación de valoraciones.

## Vista previa

Requiere Node `22.23.4`, según [.nvmrc](.nvmrc).

~~~powershell
npm ci
npm run dev
~~~

Abre `http://localhost:4321`. Con las variables de Supabase vacías se muestran las páginas públicas iniciales. El acceso administrativo queda pendiente de configuración.

Para previsualizar una publicación, sigue el flujo de publicación local. `npm run build:local` genera una compilación de preparación. `npm run build` requiere el flujo autorizado de Cloudflare Pages.

Con `PUBLIC_SUPABASE_URL` y `PUBLIC_SUPABASE_PUBLISHABLE_KEY` apuntando a Supabase remoto, `npm run dev` consulta la publicación activa con las API públicas y conserva sus rutas hasta reiniciar el servidor. Reinícialo después de publicar otra versión. Las acciones administrativas y del carrito usan esa misma base remota.

## Supabase y acceso administrativo local

1. Inicia Docker Desktop o un runtime de contenedores compatible. En PowerShell configura el secreto oficial de prueba de Turnstile antes de arrancar Supabase.

   ~~~powershell
   $env:LOCAL_TURNSTILE_AUTH_SECRET = '1x0000000000000000000000000000000AA'
   npx supabase start
   ~~~

2. Consulta `npx supabase status` para obtener la URL local y las claves. Crea estos archivos a partir de [.env.example](.env.example). Git los ignora.

   | Archivo | Variables |
   | --- | --- |
   | `.env` | `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `PUBLIC_TURNSTILE_AUTH_SITEKEY=1x00000000000000000000AA`. |
   | `.env.functions` | `APP_ENV=development`, `APP_SITE_URL=http://localhost:4321`, `APP_SUPABASE_PUBLISHABLE_KEY`, `ADMIN_USERNAME=admin` y `ADMIN_AUTH_EMAIL` con el correo que usarás para crear la cuenta. |
   | `.env.admin` | `SUPABASE_URL` y `APP_SUPABASE_SECRET_KEY` con la clave privilegiada local. |

   Las claves de Turnstile de estos pasos son las [claves oficiales para pruebas](https://developers.cloudflare.com/turnstile/troubleshooting/testing/).

3. Ejecuta `npm run provision-admin` en una terminal interactiva. Introduce el mismo correo de `.env.functions` y una contraseña de al menos 16 caracteres y como máximo 72 bytes UTF-8. El comando oculta la contraseña. Usa `npm run reset-admin` para cambiarla.
4. En terminales separadas, ejecuta `npx supabase functions serve admin-login --env-file .env.functions` y `npm run dev`. Abre `http://localhost:4321/admin/login/` e inicia sesión con el alias `admin`.

Si ya tenías una base de desarrollo, ejecuta `npx supabase migration up` para aplicar las migraciones nuevas conservando tus datos. `npx supabase db reset` recrea exclusivamente la base local y borra su contenido, incluida la cuenta administrativa.

## Publicación local

1. Guarda al menos un producto con descripción, precio, categoría activa, fotografía y variante. Marca la variante como disponible para que el producto aparezca en el catálogo.
2. En **Productos**, pulsa **Publicar cambios**. Revisa los productos incluidos y los borradores incompletos excluidos. Una edición inválida de un producto ya publicado bloquea la publicación y muestra qué corregir. Los productos agotados completos se incluyen.
3. Pulsa **Congelar versión**. Con Supabase local en marcha y los archivos `.env` y `.env.admin` apuntando a esa instancia, ejecuta `npm run snapshot:local` desde la raíz. El comando comprueba el hash del snapshot, ejecuta Astro, verifica las fichas y `publication.json`, instala la compilación en `dist/` y activa esa versión. El panel muestra el avance y la fecha de activación. Los cambios guardados después de congelar quedan pendientes para la siguiente publicación.
4. Ejecuta `npm run preview` y abre la URL que indica Astro. `npm run dev` sirve el panel de trabajo. Si cambió el código o volviste a generar `dist/` con `npm run build:local`, ejecuta `npm run snapshot:local` para recompilar las fichas de la versión activa.

Configura `PUBLIC_SITE_URL` en `.env` con el origen HTTPS real para generar las URL canónicas, las vistas previas sociales de las fichas disponibles y `sitemap.xml`. Los agotados y retirados al compilar se conservan fuera del sitemap y llevan `noindex`. El catálogo y las fichas comprueban la disponibilidad en Supabase al abrir, al recuperar el foco y cada minuto mientras la vista está visible.

La limpieza se ejecuta al final del comando. Para procesar la cola por separado, usa `npm run snapshot:local -- --cleanup-only`. Puedes comprobarla quitando una foto de un borrador que ya esté publicado. Seguirá en Storage mientras la usen la versión activa o la congelada. Publica el reemplazo y comprueba que se eliminaron las dos versiones WebP de la foto anterior.

Si la generación falla, el panel muestra el fallo y permite congelar un nuevo intento. Si se interrumpe la confirmación de la activación, vuelve a ejecutar el comando desde la misma carpeta. Si tuviste que cerrar el proceso por la fuerza y quedó `output/.snapshot-local.lock`, elimina esa carpeta vacía cuando hayas confirmado que el proceso terminó. Conserva `output/.snapshot-local-runner` para retomar el intento.

### Vista previa local con Supabase remoto

Configura en `.env` la URL HTTPS y la clave pública de la instancia remota. En `.env.admin`, configura esa misma URL en `SUPABASE_URL` y su clave privilegiada en `APP_SUPABASE_SECRET_KEY`; nunca expongas esta última en el navegador ni en Pages. La base remota debe tener aplicadas las migraciones del proyecto y una cuenta administrativa configurada.

Abre el panel en `localhost` con `npm run dev`, revisa los borradores y pulsa **Congelar versión**. Ejecuta `npm run snapshot:remote` y después `npm run preview`. El comando genera y comprueba las fichas localmente, activa la versión en la base remota y procesa la limpieza de imágenes. La activación afecta a todos los clientes que usan esa base; no despliega `dist/` a un servidor público. Para retomar un intento utiliza el mismo comando; para procesar solo la limpieza, usa `npm run snapshot:remote -- --cleanup-only`.

## Publicación automática en Cloudflare Pages

En producción, **Publicar cambios** mantiene la revisión previa y luego inicia el despliegue sin comandos locales. La base congela el snapshot; Cloudflare compila el commit de producción que ya está activo, genera las fichas y publica. Supabase activa ese snapshot solo después de comprobar el estado del despliegue y que `publication.json` servido en `PUBLIC_SITE_URL` coincide con el ID y el hash esperados. Las ediciones que se guarden durante el proceso quedan pendientes para la siguiente publicación.

La integración requiere configurar los proveedores una vez:

1. Aplica las migraciones de producción mediante `npx supabase db push --remote` y despliega `publish-catalog`, `publication-status`, `build-snapshot` y `reconcile-publication` con `npx supabase functions deploy <nombre>`. Configura en Supabase los secretos `APP_SUPABASE_SECRET_KEY`, `APP_SUPABASE_PUBLISHABLE_KEY`, `APP_SITE_URL`, `CF_ACCOUNT_ID`, `CF_PAGES_PROJECT`, `CF_API_TOKEN`, `BUILD_SNAPSHOT_TOKEN` y `RECONCILE_TOKEN`. El token de Cloudflare requiere permiso Pages Write para la cuenta y el proyecto correspondientes. No se configura la clave privilegiada en Pages.
2. En Cloudflare Pages, conecta el repositorio, usa `main` como rama de producción, `dist` como directorio de salida y `npm ci && npm run check && npm run build` como comando. Configura `NODE_VERSION=22.23.4`, las variables públicas de Supabase y Turnstile, `PUBLIC_SITE_URL` y `BUILD_SNAPSHOT_TOKEN`. Para la primera compilación, configura temporalmente `BOOTSTRAP_MODE=true`; requiere que la consulta a Supabase confirme que todavía no hay una publicación activa. Después de esa compilación, ponlo en `false` y desactiva los despliegues automáticos por cambios Git y de ramas de vista previa. Los cambios de código se publican por el flujo controlado del proyecto.
3. En Vault de Supabase, crea estos secretos desde el SQL Editor, sustituyendo los valores localmente:

   ~~~sql
   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/publication-status', 'publish_status_url');
   select vault.create_secret('<publishable-key>', 'publishable_key');
   select vault.create_secret('<same-RECONCILE_TOKEN>', 'RECONCILE_TOKEN');
   ~~~

   `RECONCILE_TOKEN` debe coincidir con el secreto configurado para Edge Functions. Supabase Cron usa esos secretos para continuar la comprobación aunque cierres el panel.
4. Inicia sesión en el dominio canónico de la tienda, pulsa **Publicar cambios**, revisa los productos y confirma **Publicar versión**. El panel informa del despliegue y consulta su estado automáticamente. Si necesita atención, **Reanudar comprobaciones** concede otros 60 intentos y no inicia otro despliegue.

La primera compilación sigue el procedimiento de bootstrap de `PROYECTO_CATALOGO.md`; este botón no configura ni migra los proveedores. Una respuesta incierta de Cloudflare nunca inicia un segundo despliegue automáticamente. La publicación conserva la versión activa hasta validar la nueva. El build de producción requiere las variables de Pages y falla si no encuentra un snapshot asociado exactamente con su URL y rama.

### Desplegar el cambio de eliminación en un sitio existente

1. Desde la raíz, comprueba el proyecto Supabase vinculado y ejecuta `npx supabase db push --dry-run --remote`. Revisa que la lista incluye `20261202000000_delete_products.sql` y aplica con `npx supabase db push --remote`. Este cambio usa una RPC de base de datos y las Edge Functions existentes.
2. Integra el cambio en `main` y sube el commit al repositorio. Con la publicación remota activa y sin una versión pendiente, configura `.env` con el Supabase remoto, la clave pública de Turnstile de producción y `PUBLIC_SITE_URL` con la URL canónica de Pages. Configura `.env.admin` con el mismo Supabase y la clave privilegiada local.
3. Ejecuta `npm run snapshot:remote` para recompilar la versión activa con el código nuevo. Comprueba en la salida el ID de la versión activa y confirma que `dist/publication.json` corresponde a esa versión. Sube ese `dist` al mismo proyecto de Pages desde `main`.

   ~~~powershell
   npx wrangler login
   $commit = git rev-parse HEAD
   npx wrangler pages deploy dist --project-name NOMBRE_DEL_PROYECTO --branch main --commit-hash $commit
   ~~~

   El botón **Publicar cambios** toma como referencia el último commit exitoso de producción en Pages. La subida directa registra el commit nuevo y vuelve a servir la versión de catálogo activa. [Subida directa a Pages](https://developers.cloudflare.com/pages/get-started/direct-upload/).
4. En el dominio de producción, entra a **Productos → Editar → Eliminar producto** con un producto de prueba. Cancela una vez para comprobar que se conserva y confirma al repetir. Comprueba que desaparece del panel y del catálogo conectado. Si estaba publicado, usa **Publicar cambios → Publicar versión** para quitar su ficha estática y procesar las imágenes cuando ya no tengan referencias.

## Pruebas desde un móvil en la misma red

Completa primero la configuración de Supabase y la cuenta administrativa indicada arriba. Este modo requiere `mkcert` instalado en Windows, Docker y acceso a internet para Turnstile. Usa HTTPS porque el editor de fotografías necesita un contexto seguro. Solo expone el servidor de desarrollo en el puerto 4322; las peticiones a Supabase pasan por ese mismo servidor.

1. Conecta el ordenador y el móvil a la misma red Wi-Fi. Ejecuta `ipconfig` y busca la dirección IPv4 del adaptador Wi-Fi.
2. Arranca Docker y Supabase como se indica arriba. En una terminal, ejecuta el siguiente comando sustituyendo la dirección por la IPv4 del ordenador:

   ~~~powershell
   npm run dev:mobile -- 192.168.1.166
   ~~~

   El comando crea un certificado para esa dirección y genera `.env.mobile.functions` a partir de `.env.functions`. Si cambia la dirección IP, repite este paso y reinicia también la función del siguiente paso.
3. En otra terminal, desde la carpeta del proyecto, ejecuta:

   ~~~powershell
   npx supabase functions serve admin-login --env-file .env.mobile.functions
   ~~~

   Si ya tenías ese comando ejecutándose con `.env.functions`, detenlo antes para que la función use el nuevo origen. Mantén abiertas ambas terminales.
4. Pasa al teléfono **solo** `.mobile/catalogo-ca.crt` e instálalo como certificado de autoridad de confianza. En Android, busca en Ajustes la opción de instalar un certificado de CA; el nombre de la opción varía por dispositivo. En iPhone, instala el perfil y activa la confianza para el certificado en Ajustes > General > Información > Ajustes de confianza de certificados. Nunca copies `rootCA-key.pem` ni `.mobile/key.pem` al teléfono.
5. En el navegador del móvil abre `https://<IPv4>:4322/admin/login/` y accede con la cuenta administrativa local. Al terminar de probar, puedes eliminar el certificado de confianza del teléfono.

Si el móvil no conecta, comprueba que la red no aísle los dispositivos y que el firewall permita el puerto TCP 4322 desde la red local. Si usas el firewall de Windows y no existe una regla para ese puerto, ejecuta esto en PowerShell **como administrador**:

~~~powershell
New-NetFirewallRule -DisplayName 'Catálogo desarrollo móvil' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 4322 -RemoteAddress LocalSubnet -Profile Any
~~~

Para retirar la regla después, ejecuta `Remove-NetFirewallRule -DisplayName 'Catálogo desarrollo móvil'` como administrador. Este modo está destinado a una red de confianza: otros dispositivos de esa red podrán alcanzar el servidor mientras esté activo.

## Cómo verificar

~~~powershell
npm run check
npm run test
npm run db:test
npm run build:local
~~~

1. En administración, abre **Nuevo producto**, completa el nombre y guarda. Vuelve a **Productos** y busca el borrador por su nombre.
2. En el editor guardado, elige **Talla y color**, crea dos combinaciones y guarda. Marca una como disponible y cambia el modo. Comprueba que la combinación anterior aparece «Fuera del borrador» y conserva su disponibilidad. Vuelve al modo anterior y restaura esa combinación.
3. Añade dos fotos JPEG, PNG o WebP, guárdalas y cambia su orden con **Mover antes**. Comprueba que la nueva portada aparece en la lista y que una cuarta foto se rechaza. Las referencias se guardan al pulsar **Guardar borrador**.
4. En **Categorías**, crea una subcategoría bajo una categoría principal. Retira la subcategoría y comprueba que deja de aparecer entre las opciones del editor. Si es la única categoría activa de un producto completo y sin retirar, reasigna el producto antes de retirarla.
5. En **Negocio**, elige **Horario semanal** y prueba un intervalo válido y otro cuyo cierre sea anterior a la apertura. Guarda y vuelve a abrir el formulario. Publica y comprueba el horario en **La tienda** en la vista previa.
6. Abre el mismo borrador en dos sesiones. Guarda en la primera y luego intenta guardar en la segunda. El panel conserva los cambios locales de la segunda y muestra el conflicto.
7. En la vista previa publicada, busca un término con y sin tilde. Combina categoría, talla, género y precio, cambia el orden y comparte la URL. Con más de 24 resultados, pasa a la segunda página, aplica un filtro y usa **Atrás** para volver.
8. Abre una ficha desde los resultados, cambia la foto, amplíala y cierra el diálogo con Escape. Prueba una combinación agotada y vuelve al catálogo para comprobar que conserva los filtros. En administración, agota la última variante disponible o retira el producto y vuelve a la ficha. Debe mostrar «Este producto no está disponible» y desaparecer del listado en la siguiente consulta.
9. Si configuraste el origen canónico, abre `/sitemap.xml` y revisa el código fuente de una ficha disponible y otra agotada. Comprueba los metadatos, la portada social y la ausencia de la ficha agotada en el sitemap. Para comprobar los cambios de indexación tras reponer, vuelve a publicar.

## Configuración externa pendiente

El responsable técnico creará el repositorio privado, Supabase Free, Cloudflare Pages Free y los widgets Turnstile de producción. Las funciones administrativas de esta entrega se pueden probar con la instancia local y las claves de prueba de Turnstile.

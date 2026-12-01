# Especificación del proyecto: catálogo web de una tienda física

**Archivo:** `PROYECTO_CATALOGO.md`  
**Versión:** 1.0  
**Fecha:** 28 de noviembre de 2026  
**Ubicación del negocio:** Regla, La Habana, Cuba  
**Estado:** implementación en curso. La publicación y la consulta del catálogo están disponibles en local.

**Última revisión del estado:** 30 de noviembre de 2026.

## Índice

- [0. Seguimiento de implementación](#0-seguimiento-de-implementación)
- [1. Propósito, alcance y reglas de lectura](#1-propósito-alcance-y-reglas-de-lectura)
- [2. Configuración inicial y datos comerciales pendientes](#2-configuración-inicial-y-datos-comerciales-pendientes)
- [3. Actores y permisos funcionales](#3-actores-y-permisos-funcionales)
- [4. Mapa de páginas y navegación](#4-mapa-de-páginas-y-navegación)
- [5. Diseño y comportamiento adaptable](#5-diseño-y-comportamiento-adaptable)
- [6. Catálogo y modelo funcional del producto](#6-catálogo-y-modelo-funcional-del-producto)
- [7. Buscador, filtros, ordenación y paginación](#7-buscador-filtros-ordenación-y-paginación)
- [8. Tarjeta y ficha de producto](#8-tarjeta-y-ficha-de-producto)
- [9. Fotografías y carga desde móvil](#9-fotografías-y-carga-desde-móvil)
- [10. Carrito y WhatsApp](#10-carrito-y-whatsapp)
- [11. Valoraciones: experiencia y reglas de negocio](#11-valoraciones-experiencia-y-reglas-de-negocio)
- [12. Información del negocio, mapa y horarios](#12-información-del-negocio-mapa-y-horarios)
- [13. Administración y edición concurrente](#13-administración-y-edición-concurrente)
- [14. Arquitectura y modelo de datos](#14-arquitectura-y-modelo-de-datos)
- [15. Errores, rendimiento, SEO y compatibilidad](#15-errores-rendimiento-seo-y-compatibilidad)
- [16. Seguridad, autenticación y protección de valoraciones](#16-seguridad-autenticación-y-protección-de-valoraciones)
- [17. Despliegue gratuito y publicación](#17-despliegue-gratuito-y-publicación)
- [18. Estructura del repositorio y contrato de entrega técnica](#18-estructura-del-repositorio-y-contrato-de-entrega-técnica)
- [19. Criterios de aceptación](#19-criterios-de-aceptación)
- [20. Orden de implementación y condición de finalización](#20-orden-de-implementación-y-condición-de-finalización)
- [21. Referencias y vigencia](#21-referencias-y-vigencia)

## 0. Seguimiento de implementación

**Implementado** indica que la función está en el código. **Parcial** indica que falta parte del requisito. **Pendiente** indica que falta la función o su configuración. **Por verificar** indica que existe el flujo, pero falta comprobar el escenario completo. La [sección 19](#19-criterios-de-aceptación) identifica el estado de cada prueba.

| Bloque | Estado | Qué está disponible y qué falta |
|---|---|---|
| Base y administración | Implementado | Astro, Supabase local, migraciones, categorías iniciales, acceso por alias con Turnstile, aprovisionamiento y recuperación manual. El panel permite gestionar productos, categorías, variantes y disponibilidad con protección por revisión. Quedan pruebas de acceso simultáneo y recuperación. |
| Fotografías | Implementado | Carga de hasta tres fotos, optimización WebP, portada, reordenación y limpieza de archivos sin referencias. Queda comprobar la carga desde un móvil real y la recuperación ante el fallo de una de las dos subidas. |
| Publicación local | Implementado | El panel revisa los borradores y congela una versión. `npm run snapshot:local` valida el hash, genera y comprueba las fichas y el manifiesto, activa la versión y procesa la limpieza. `npm run preview` sirve el resultado. |
| Catálogo público y fichas | Implementado | Tarjetas, búsqueda, filtros, ordenación, paginación, fichas con galería, variantes, cantidad y adición al carrito con revalidación. Falta comprobar el recorrido completo en dispositivo real. |
| Información pública del negocio | Parcial | El panel guarda los datos como borrador. La vista publicada muestra nombre, descripción, dirección, enlace de ubicación, horario semanal y contactos. Faltan el mapa bajo demanda, el estado abierto/cerrado calculado con hora de servidor en `America/Havana`, los contactos en el pie y el refresco de configuración pública al recuperar el foco. |
| Carrito y WhatsApp | Implementado | Persistencia local, contador, edición de cantidades, validación de disponibilidad y precios, aceptación de cambios, mensaje y alternativas de copia y apertura. La migración y las pruebas SQL se ejecutaron en Supabase local; queda comprobar el recorrido completo y WhatsApp en dispositivos reales. |
| Valoraciones | Parcial | La base de datos guarda la estructura de puntuaciones y agrega las aprobadas. Catálogo y fichas muestran el resultado y permiten ordenar por valoración. Faltan el envío de estrellas, Turnstile para valoraciones, los límites y la cola de moderación. |
| SEO y privacidad | Parcial | El build local genera metadatos y, con origen canónico, sitemap y etiquetas sociales. Falta condicionar la indexación y la inclusión de fichas en el sitemap a que estén configurados el nombre comercial y WhatsApp. Falta completar el aviso de privacidad para carrito, votos, mapa y WhatsApp. |
| Cloudflare Pages y producción | Pendiente | Faltan el build autorizado, bootstrap, despliegue, seguimiento y reconciliación, encabezados de seguridad y configuración de servicios de producción. `npm run build` sigue bloqueado por el requisito de snapshot autorizado. |
| Pruebas y puesta en marcha | Parcial | Hay pruebas unitarias y SQL. Faltan el comando `npm run test:e2e`, la comprobación de los tamaños y navegadores acordados, pruebas en dispositivo real y las comprobaciones de despliegue y rendimiento. |
| Datos del negocio | Pendiente | Completar los valores reales desde el panel cuando estén disponibles. La preparación local puede usar los textos previstos para campos vacíos. Los fixtures se reservan para pruebas. |

Para completar el recorrido local, sigue con [carrito y WhatsApp](#10-carrito-y-whatsapp), [valoraciones](#11-valoraciones-experiencia-y-reglas-de-negocio), los detalles pendientes de [la tienda](#12-información-del-negocio-mapa-y-horarios) y los [criterios de aceptación](#19-criterios-de-aceptación). El [README](README.md#publicación-local) tiene los pasos para publicar y revisar una versión local.

El 30 de noviembre de 2026 se ejecutaron `npm run check`, `npm run test` (30 pruebas aprobadas) y `npm run build:local` (compilación de preparación). `npm run db:test` quedó pendiente de ejecución efectiva porque Supabase local no estaba disponible. Quedan por probar el flujo en navegador y las comprobaciones en dispositivos reales.

## 1. Propósito, alcance y reglas de lectura

Crear una web sencilla, en español, para consultar ropa, zapatos, perfumes y accesorios de una única tienda física. El visitante busca productos, selecciona talla y color cuando corresponda, forma un carrito y abre WhatsApp con una solicitud. El pago y la confirmación de la venta se acuerdan directamente con la tienda.

Este documento es la fuente de requisitos para implementar y verificar la primera versión. Las palabras **debe**, **no debe** y los límites numéricos expresan requisitos. Un ejemplo no autoriza añadir campos o funcionalidades. Los valores predeterminados adoptados aquí completan decisiones técnicas que el usuario dejó abiertas; no son datos comerciales inventados.

### 1.1. Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Negocio | Una tienda física en Regla, La Habana; nombre pendiente. |
| Público e idioma | Todo público; interfaz exclusivamente en español. |
| Productos | Ropa, zapatos, perfumes y las categorías iniciales detalladas en este documento. |
| Categorías | Un producto puede pertenecer a varias. |
| Variantes | Talla y color; disponibilidad disponible/agotado por combinación. |
| Precio | Un precio por producto, exclusivamente en USD, igual para todas sus variantes. |
| Imágenes | Máximo tres fotografías por producto; administración desde el móvil. |
| Agotados y retirados | Se ocultan del catálogo, búsqueda y filtros públicos. |
| Inicio | El catálogo es la página principal. |
| Filtros | Categoría, talla, precio y género. |
| Ordenaciones | Precio ascendente, precio descendente y mejor valoración. |
| Carrito | Sin registro y sin solicitar datos personales del comprador. |
| WhatsApp | Nombre, talla, color, cantidad, precio unitario y subtotal por producto. |
| Valoraciones | Cualquier visitante puede enviar una puntuación entera de 1 a 5; sin texto. |
| Administración | Una cuenta compartida por dos personas; acceso con usuario y contraseña. |
| Recuperación de acceso | Manual, por el responsable técnico. |
| Publicación | Botón «Publicar cambios». |
| Servicios | Astro, Vite, Tailwind, Cloudflare Pages y Supabase; coste monetario cero como condición estricta. |
| Situación inicial | Tienda cerrada; datos comerciales pendientes representados con placeholders. |

### 1.2. Exclusiones expresas

No forman parte de la primera versión: pagos en línea, pedidos persistidos, estados de venta, reservas, descuento automático de existencias, inventario numérico, registro de compradores, perfiles de compradores, comentarios o fotografías en valoraciones, distintas cuentas de administrador, permisos por empleado, promociones o cupones, varias monedas, precio por variante, favoritos, importación/exportación, operaciones masivas, copias de seguridad, analítica comercial, píxeles publicitarios, notificaciones, envíos de correo, WhatsApp Business API, chatbots, PWA, funcionamiento sin conexión y búsqueda con IA.

El historial del código fuente y las versiones de despliegue que mantenga el proveedor no constituyen un sistema de copia de seguridad de los productos o imágenes. La aplicación no incorporará respaldos ni exportaciones de datos.

### 1.3. Decisiones adoptadas para cerrar detalles abiertos

| ID | Decisión adoptada | Motivo |
|---|---|---|
| D01 | Mantener Astro con salida estática en Pages; JavaScript del navegador consulta datos operativos en Supabase. | Cumple la elección tecnológica y permite un catálogo público ligero. |
| D02 | Guardar contenido como borrador; publicar una versión inmutable y verificar su despliegue. | Evita mostrar productos nuevos sin una ficha disponible. |
| D03 | Disponibilidad y retirada actúan en la siguiente consulta conectada, sin esperar a publicar. | Permite ocultar productos con rapidez. |
| D04 | Género: Hombre, Mujer o Unisex. | «Infantil» es una segmentación de edad, no un género; puede expresarse con categorías o descripción. |
| D05 | Un producto sin talla/color tiene una variante técnica con ambos atributos ausentes. | Los perfumes y algunos accesorios no deben exigir atributos artificiales. |
| D06 | Orden inicial por precio ascendente; 24 productos por página. | Completa las tres ordenaciones solicitadas sin añadir novedades. |
| D07 | Diseño neutro provisional, claro, definido en la sección 5. | La marca todavía no está definida. |
| D08 | Conservar aprobación previa de las puntuaciones. | La respuesta 19-A eligió visitantes con protección y revisión previa; la respuesta 20 restringe su contenido a estrellas. Se añade únicamente la cola mínima necesaria, aunque no se repitiera en la enumeración administrativa de la respuesta 22. |
| D09 | Alias administrativo inicial `admin`; identidad interna de Supabase oculta detrás del alias. | Respeta el acceso por nombre de usuario sin sustituirlo por un formulario de correo. |
| D10 | Tienda cerrada significa atención física cerrada; el catálogo sigue accesible. | Evita confundir el horario del local con la disponibilidad del sitio. |

## 2. Configuración inicial y datos comerciales pendientes

Los siguientes datos son configuración, no decisiones funcionales pendientes. Deben poder completarse desde el panel. Nunca se publicarán números, direcciones o cuentas ficticios como si fueran reales.

| Dato | Valor inicial almacenado | Presentación pública inicial |
|---|---|---|
| Nombre comercial | `null` | «Catálogo de la tienda». |
| Descripción del negocio | `null` | «Información del negocio pendiente». |
| Localidad | `Regla` | Regla. |
| Ciudad | `La Habana` | La Habana. |
| País | `Cuba` | Cuba. |
| Dirección exacta | `null` | «Dirección pendiente de confirmar. Regla, La Habana». |
| URL del mapa y enlace de ubicación | `null` | Bloque «Ubicación pendiente»; sin mapa ni enlace funcional. |
| Estado de atención | `closed_temporarily` | «La tienda está cerrada actualmente». |
| Horario semanal | Siete días sin horario configurado | «Horario pendiente de confirmar». |
| WhatsApp | `null` | «El contacto por WhatsApp estará disponible próximamente». |
| Teléfono adicional y correo de contacto | `null` | No mostrar enlaces. |
| Instagram, Facebook y TikTok | `null` | No mostrar iconos ni enlaces. |
| Moneda | `USD` | No editable. |
| Idioma | `es` | No hay selector de idioma. |
| Zona horaria del negocio | `America/Havana` | Se usa para los horarios y fechas de operación de la tienda. |

Reglas iniciales:

1. Permitir navegar y preparar un carrito aunque falte el número de WhatsApp.
2. Deshabilitar «Consultar por WhatsApp» mientras no exista un número válido.
3. Permitir copiar un listado únicamente después de revalidar sus productos y precios.
4. No colocar un marcador en el centro de Regla para simular la ubicación exacta.
5. No incluir productos de demostración, opiniones inventadas ni precios ficticios en producción.
6. Mientras falten el nombre comercial real o WhatsApp, generar páginas con `noindex,follow`. La configuración incompleta no bloquea una publicación de preparación.
7. Considerar operativo el canal comercial cuando ambos campos estén completos y al menos un producto sea públicamente visible. La tienda física puede seguir cerrada.
8. La publicación posterior a completar los campos debe actualizar las directivas de indexación y los metadatos. Ningún cambio garantiza por sí mismo que Google indexe el sitio.

## 3. Actores y permisos funcionales

| Actor | Acciones permitidas |
|---|---|
| Visitante | Consultar productos visibles, filtrar, buscar, ordenar, consultar negocio, usar carrito, preparar WhatsApp y enviar una puntuación. |
| Administrador compartido | Gestionar catálogo y negocio, aprobar/rechazar puntuaciones y publicar cambios. |
| Responsable técnico | Crear/configurar servicios, desplegar código y migraciones, aprovisionar o recuperar la cuenta y atender fallos técnicos. |

Las dos personas administradoras usan la misma identidad y pueden mantener sesiones simultáneas. No existe atribución individual de cambios a cada persona. Acceder a `/admin/` no concede permisos por sí mismo.

## 4. Mapa de páginas y navegación

| Ruta | Contenido | Acceso e indexación |
|---|---|---|
| `/` | Catálogo, búsqueda, filtros, ordenación y paginación. | Público; indexable cuando la configuración esté lista. |
| `/producto/<slug>/` | Ficha de producto, variantes, galería y puntuaciones. | Público; depende de visibilidad y configuración. |
| `/carrito/` | Líneas, cantidades, subtotales, total y acceso a WhatsApp. | Público; `noindex,follow`. |
| `/tienda/` | Descripción, ubicación, horario, contactos y condiciones del canal. | Público; indexable cuando corresponda. |
| `/privacidad/` | Explicación breve de almacenamiento local, puntuaciones y servicios externos. | Público; `noindex,follow`; sin formulario. |
| `/admin/login/` | Usuario, contraseña e inicio de sesión. | Público únicamente como formulario; `noindex,nofollow`. |
| `/admin/` | Productos y estado de publicación. | Datos protegidos; `noindex,nofollow`. |
| `/admin/productos/nuevo/` | Alta de producto. | Administrador. |
| `/admin/productos/editar/?id=<uuid>` | Edición de un producto existente. | Administrador; ruta estática con ID validado. |
| `/admin/categorias/` | Categorías y subcategorías. | Administrador. |
| `/admin/negocio/` | Datos del negocio y contactos. | Administrador. |
| `/admin/valoraciones/` | Cola mínima de puntuaciones. | Administrador. |
| `/404.html` | «No encontramos esta página» y enlace al catálogo. | HTTP 404 para rutas inexistentes. |

La edición administrativa usa una ruta estática y un parámetro; no necesita generar una página Astro nueva por cada producto del panel. Las rutas desconocidas no deben redirigirse silenciosamente al catálogo con respuesta 200.

Navegación pública: nombre de la tienda con enlace a `/`, «La tienda» y «Carrito» con contador de unidades solicitadas. El pie incluye «Administración», «Privacidad» y la información de contacto válida. No hay portada independiente ni carrusel publicitario.

## 5. Diseño y comportamiento adaptable

### 5.1. Sistema visual provisional

| Propiedad | Valor |
|---|---|
| Fondo general | `#FFFFFF`. |
| Fondo secundario y fotografías | `#F5F5F4`. |
| Texto principal | `#111827`. |
| Texto secundario | `#4B5563`. |
| Color de acción | `#0F766E`; texto de botón blanco. |
| Borde | `#E5E7EB`. |
| Error | `#B91C1C`; siempre acompañado de texto. |
| Tipografía | `system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`. |
| Texto base | 16 px; interlineado 1,5. |
| Radio de tarjetas y controles | 12 px. |
| Controles táctiles | Al menos 44 × 44 px. Botones principales y campos de una línea de 48 px de alto como mínimo. |
| Anchura máxima de contenido | 1.200 px, centrada. |
| Espaciado base | Múltiplos de 4 px; márgenes laterales 16/24/32 px. |
| Tema | Claro; sin selector de modo oscuro. |
| Animaciones | Transiciones de 160 ms; se suprimen con `prefers-reduced-motion`. |

Esta paleta no representa una identidad comercial aprobada. Queda como diseño inicial ejecutable. Cambiar colores o tipografía posteriormente será un cambio de código; no se añade un constructor visual al panel. Mientras no haya logo se utiliza el nombre en texto y un favicon geométrico neutro generado como SVG local.

### 5.2. Distribución

- La cabecera pública contiene el nombre, «La tienda» y «Carrito». El catálogo comienza con el buscador, los filtros y el listado.
- De 320 a 639 px: catálogo de dos columnas, márgenes de 16 px, separación de 12 px, nombre del producto de 16 px y ficha en una columna. Los filtros se abren en un diálogo desde abajo hasta el ancho de escritorio.
- De 640 a 1.023 px: catálogo de tres columnas; ficha en una o dos columnas según espacio.
- Desde 1.024 px: catálogo de cuatro columnas, filtros laterales y ficha con galería a la izquierda y compra a la derecha.
- Fotografías de tarjeta en un contenedor 4:5 con `object-fit: contain`; no cortar zapatos o frascos para llenar el área.
- El panel de administración debe ser utilizable a 360 px de ancho. El buscador aparece al inicio, seguido de «Nuevo producto» y el acceso «Publicar cambios» cuando está disponible. Las tarjetas muestran una miniatura de 56 × 70 px si hay foto, nombre, precio, estado y «Editar» visible.
- El editor móvil presenta Datos → Fotos → Variantes en un formulario continuo con «Guardar borrador» fijo abajo. Las fotos se habilitan después del primer guardado.
- No bloquear el contenido con ventanas promocionales ni banners de registro.

### 5.3. Accesibilidad

Usar HTML semántico, títulos jerárquicos, etiquetas visibles, foco de teclado perceptible, enlaces con nombres descriptivos y mensajes de validación asociados a sus campos. Las estrellas deben ser un grupo de opciones accesible por teclado, no solo iconos que reaccionan al ratón. Los diálogos cierran con Escape, contienen el foco y lo devuelven al control de origen. Los estados de error y disponibilidad no se comunican solo por color.

## 6. Catálogo y modelo funcional del producto

### 6.1. Campos y validaciones

| Campo | Tipo/regla | Obligatorio para publicar |
|---|---|---|
| Identificador | UUID generado por el sistema, inmutable. | Sí; automático. |
| Nombre | Texto plano, 2–120 caracteres después de recortar extremos. | Sí. |
| Descripción | Texto plano, 1–4.000 caracteres; conserva saltos de línea. No HTML ni Markdown ejecutable. | Sí. |
| Categorías | Entre 1 y 10 categorías activas, sin duplicados. | Sí. |
| Género | `hombre`, `mujer` o `unisex`; en la UI Hombre/Mujer/Unisex. | Sí; predeterminado Unisex. |
| Precio | Entero en centavos, de 1 a 99.999.999; representa 0,01–999.999,99 USD. | Sí. |
| Fotografías | Entre 1 y 3 imágenes válidas; la primera es la portada. | Sí. |
| Variantes | Entre 1 y 100 combinaciones no retiradas del borrador; las históricas no cuentan. | Sí. |
| Talla | Texto normalizado de 1–20 caracteres o `null`. | Solo cuando el producto utiliza esta dimensión. |
| Color | Texto normalizado de 1–40 caracteres o `null`. | Solo cuando el producto utiliza esta dimensión. |
| Disponibilidad | Booleano por variante; falso inicialmente. | Sí. |
| Slug | Generado a partir del nombre y sufijo estable del UUID; único. | Sí; automático. |

No se añade campo SKU, marca, material, descuento, precio anterior ni unidades en inventario. Esos datos solo pueden aparecer como parte del texto de descripción cuando sean pertinentes. No se crea una dimensión adicional de volumen para perfumes.

Todos los productos tienen un único precio. El dinero se calcula en centavos enteros, nunca con sumas de importes decimales binarios. Presentación pública: dos decimales, separador decimal coma y sufijo `USD`, por ejemplo `12,99 USD`. El panel admite coma o punto decimal al introducir el precio, pero rechaza separadores ambiguos, exponentes, negativos y más de dos decimales.

### 6.2. Categorías iniciales

| Categoría principal | Subcategorías iniciales |
|---|---|
| Zapatos | Deportivos; Casuales; Sandalias. |
| Ropa | Camisetas / Pullovers; Pantalones; Shorts. |
| Accesorios | Gorras; Bolsos. |
| Perfumes | Sin subcategorías iniciales. |

Máximo dos niveles: principal y subcategoría. Un producto puede pertenecer a varias categorías, incluso de ramas diferentes. No se obliga a seleccionar además el padre si ya se seleccionó una subcategoría. Filtrar por una categoría principal incluye sus subcategorías.

Nombres de categoría: 2–60 caracteres. Slug automático y único; permanece estable después de su primera publicación. No se permiten ciclos, padres inactivos ni categorías duplicadas bajo el mismo padre, considerando mayúsculas y tildes. Orden inicial: el de la tabla; orden de subcategorías: el de la enumeración. El panel permite cambiar nombre, padre y posición, crear y retirar categorías. No permite retirar una categoría si dejaría un producto publicable sin ninguna categoría activa; se exige reasignarlo primero.

### 6.3. Variantes

Cada producto declara uno de cuatro modos: sin atributos, solo talla, solo color o talla y color. La coherencia de dimensiones y los límites de cantidad se aplican a las variantes no retiradas del borrador. Las variantes históricas se conservan fuera de esos límites y no se mezclan con las nuevas para validar el modo.

- Sin atributos: exactamente una variante con talla y color `null`.
- Solo talla: talla presente en todas las variantes y color `null`.
- Solo color: color presente en todas las variantes y talla `null`.
- Ambas dimensiones: talla y color presentes en todas las variantes.

Normalizar valores con Unicode NFKC, recortar extremos, colapsar espacios repetidos y comparar sin diferencias de mayúsculas. Conservar una presentación legible. Dos combinaciones equivalentes son duplicadas, también cuando contienen `null`.

El orden de las opciones es el orden definido por el administrador. No se convierten tallas europeas a estadounidenses ni se presupone equivalencia entre marcas. El formulario ofrece sugerencias S, M, L, XL y tallas numéricas, pero admite valores válidos introducidos por el administrador.

Una combinación ya publicada mantiene su ID y sus atributos. Para cambiar su talla/color se incorpora otra combinación al borrador y se marca la anterior como retirada del borrador; no se reasigna el significado de un ID que pueda existir en carritos. Si esa combinación ya existió, se restaura su ID histórico, sin crear un duplicado. Guardar esta edición estructural no modifica la disponibilidad de la publicación activa: las variantes dejan de ser válidas públicamente cuando se activa un snapshot que ya no las contiene. Para agotarlas antes de publicar se utiliza expresamente su interruptor operativo. Al restaurar una combinación se conserva su disponibilidad operativa almacenada, que el administrador puede revisar antes de publicar. El modo de atributos se cambia con este mismo procedimiento; las identidades históricas permanecen fuera del conjunto vigente.

### 6.4. Visibilidad

Un producto es visible si, y solo si:

```text
está incluido en la publicación activa
Y no está retirado
Y existe al menos una variante incluida en esa publicación
  cuya disponibilidad actual es verdadera
```

Una variante nueva guardada como borrador no vuelve visible un producto hasta que esa variante forme parte de la publicación activa. Retirar un producto es una operación reversible de ocultación, no un borrado de datos.

Consecuencias:

1. Agotados y retirados no aparecen en tarjetas, búsqueda, resultados ni opciones de filtros sin coincidencias.
2. Una variante agotada de un producto que aún es visible aparece deshabilitada en su ficha.
3. Un enlace directo a un producto no disponible muestra únicamente «Este producto no está disponible», un enlace al catálogo y la navegación general. El contenido de compra y sus fotografías se ocultan después de la comprobación operativa.
4. El cambio se comprueba al cargar, al recuperar el foco y antes de agregar al carrito o preparar WhatsApp. Las vistas abiertas se revalidan cada 60 segundos mientras sean visibles.
5. No se promete retirar inmediatamente copias de HTML o vistas previas conservadas por terceros. La actualización del HTML y los metadatos se realiza al publicar.
6. Las rutas de productos temporalmente agotados se mantienen para que una reposición no necesite crear otra URL. Los retirados conservan una ruta de aviso cuando se regenera el sitio; no se muestran como productos.

## 7. Buscador, filtros, ordenación y paginación

### 7.1. Buscador general

- Campo visible en la cabecera del catálogo, con etiqueta «Buscar productos» y botón para limpiar.
- Busca en nombre, descripción y nombres de categorías de productos visibles.
- Consulta de hasta 100 caracteres, normalizada sin diferencias de mayúsculas y tildes.
- Ignora espacios repetidos. Cada palabra debe coincidir en alguno de esos campos; no exige que todas aparezcan en un mismo campo.
- Trata `pullover`, `pullovers`, `camiseta`, `camisetas`, `t-shirt`, `t-shirts` y `tshirt` como equivalencias de búsqueda. La normalización de estas expresiones se aplica tanto a la consulta como al texto buscable antes de dividir en palabras.
- Ejecuta una búsqueda tras 300 ms sin escribir o inmediatamente al pulsar Enter. Cancela la respuesta anterior si llega después de otra consulta más reciente.
- No incluye corrección automática de faltas, búsqueda semántica, voz ni búsqueda por imágenes.

### 7.2. Filtros

| Filtro | Comportamiento |
|---|---|
| Categoría | Selección múltiple; seleccionar padre incluye descendientes. |
| Talla | Selección múltiple; solo tallas presentes en variantes disponibles. Productos sin talla no coinciden cuando este filtro está activo. |
| Precio | Mínimo y máximo opcionales, inclusivos, en USD; validación igual a la del precio. |
| Género | Selección múltiple de Hombre, Mujer y Unisex. Cada valor coincide exactamente; Hombre no incluye Unisex automáticamente. |

Dentro de una dimensión se combina con **OR**; entre dimensiones y buscador se combina con **AND**. Un producto multicategoría se cuenta una sola vez. Si mínimo supera máximo, mostrar «El precio mínimo no puede superar el máximo» y no aplicar ese rango hasta corregirlo.

Mostrar filtros activos y «Limpiar filtros», que restablece todos los filtros, conserva el texto de búsqueda y vuelve a la página 1. Limpiar el buscador es una acción independiente. Los filtros disponibles se calculan sobre los productos visibles que cumplen búsqueda y otros filtros, excluyendo el propio filtro al calcular sus opciones.

### 7.3. Ordenaciones

| Valor de URL | Regla |
|---|---|
| `precio-asc` | Precio ascendente; predeterminado. |
| `precio-desc` | Precio descendente. |
| `valoracion` | Promedio aprobado descendente; después cantidad de puntuaciones aprobadas descendente; sin puntuaciones al final. |

Último desempate para todas: nombre normalizado ascendente y UUID ascendente. El orden por valoración usa el promedio completo; el redondeo es solo visual.

### 7.4. Estado de URL y páginas

Usar `q`, `categoria`, `talla`, `genero`, `min`, `max`, `orden` y `pagina`. Los filtros múltiples usan parámetros repetidos. Categorías se expresan con slug, precios con decimal de punto y página con entero desde 1. Codificar todos los valores con `URLSearchParams`.

Ejemplo de formato, sin representar datos reales:

```text
/?q=camiseta&categoria=ropa&talla=M&genero=unisex&min=10&max=30&orden=precio-asc&pagina=1
```

Cambiar búsqueda, filtro u orden vuelve a la página 1. Ofrecer botones anterior/siguiente y número de página; tamaño fijo de 24. Si una página deja de existir tras un cambio operativo, mostrar la última página válida y actualizar la URL. Parámetros desconocidos se ignoran; valores inválidos se eliminan y se sustituyen por los predeterminados. Atrás/adelante del navegador restaura la consulta.

No descargar todo el catálogo al navegador para filtrar. La consulta al backend pagina y filtra; la cantidad inicial de productos es desconocida.

## 8. Tarjeta y ficha de producto

La tarjeta muestra portada, nombre, precio y promedio/cantidad de puntuaciones aprobadas. Si no hay puntuaciones, muestra «Sin valoraciones». Pulsar la tarjeta abre la ficha. No se añade directamente desde una tarjeta, para evitar omitir la selección de variantes.

La ficha contiene, en este orden:

1. Enlace «Volver al catálogo» que conserva el estado de búsqueda si existe.
2. Galería de una a tres fotografías con ampliación en diálogo. En móvil se cambia de foto deslizando o con «Anterior» y «Siguiente», con indicador «1 de 3». En pantallas más anchas se pueden usar las miniaturas. Sin reproducción automática.
3. Nombre, precio y categorías como enlaces al catálogo filtrado.
4. Género y descripción.
5. Selectores de talla y color solo para las dimensiones aplicables.
6. Cuando se implemente el carrito, mostrar la cantidad solicitada y el botón «Añadir al carrito» inmediatamente después de talla y color, dentro del contenido de la ficha.
7. Aviso «La tienda confirmará la disponibilidad y la cantidad por WhatsApp».
8. Promedio, cantidad de puntuaciones y control para valorar.

Si hay una única opción disponible para una dimensión, seleccionarla automáticamente. Si hay varias, exigir selección explícita. Al seleccionar una dimensión, deshabilitar combinaciones que no tengan una variante disponible. Nunca seleccionar silenciosamente una variante distinta de la que eligió el visitante.

Cantidad inicial 1; rango entero 1–99. Es un límite de la interfaz, no una declaración de existencias. No mostrar «Quedan X», porque no se conoce un inventario numérico.

Tras agregar: informar «Producto añadido al carrito», actualizar contador y ofrecer «Ver carrito». No navegar automáticamente al carrito ni añadir un modal obligatorio.

## 9. Fotografías y carga desde móvil

### 9.1. Reglas de entrada

- Hasta tres fotografías por producto. Las miniaturas derivadas no cuentan como fotografías adicionales.
- Entrada: JPEG/JPG, PNG o WebP; máximo 12 MiB por archivo y 40 megapíxeles decodificados.
- HEIC/HEIF, GIF, SVG y vídeo se rechazan con un mensaje que indique guardar o exportar como JPEG/PNG/WebP. No contratar conversión externa.
- Selector compatible con galería y cámara mediante el control de archivo del dispositivo; no imponer `capture` de forma que impida seleccionar imágenes existentes.
- Validar y optimizar antes de subir. No almacenar el archivo original como copia adicional.

### 9.2. Optimización

Crear dos archivos WebP por fotografía:

| Versión | Dimensión máxima | Tamaño máximo |
|---|---:|---:|
| Detalle | Lado mayor 1.280 px; sin ampliar originales menores. | 300 KiB. |
| Miniatura | Lado mayor 480 px; sin ampliar originales menores. | 64 KiB. |

Preservar proporción y orientación; eliminar metadatos del original al reexportar. Empezar con calidad 0,82 y bajar en pasos de 0,08 hasta 0,50. Si aún supera el límite, reducir ambos lados al 80 % y repetir, sin bajar de 320 px en el lado mayor. Si no puede cumplir, rechazar con explicación; no subir un archivo fuera del límite.

Subir secuencialmente las fotografías de un producto para limitar memoria del móvil. Mostrar progreso, permitir reintentar y no sustituir la referencia anterior hasta que ambas versiones nuevas estén guardadas. Si falla una de las dos subidas, limpiar la otra cuando sea seguro o registrar limpieza pendiente.

Primera fotografía = portada. Permitir reordenar mediante «Mover antes/después», además del arrastre opcional. Texto alternativo automático: `<nombre del producto>, imagen <número>`. No hay fotografías asignadas a colores ni cambio de galería al seleccionar una variante.

Las imágenes se guardan en Supabase Storage, bucket público `product-images`, rutas con UUID nuevos y sin nombres originales. Solo el administrador puede escribir. Las URLs publicadas son públicas; no se consideran confidenciales los archivos subidos a ese bucket, aunque un producto todavía esté en borrador. Los datos del borrador sí quedan protegidos.

La eliminación física solo procede si ninguna versión activa, pendiente o borrador utiliza el objeto. No borrar un objeto todavía referenciado por una publicación. Una limpieza de archivos huérfanos durante operaciones administrativas y publicación es mantenimiento de capacidad, no respaldo.

La optimización no utiliza el servicio de transformaciones de Supabase, que no está incluido en Free. Véase [la documentación de imágenes](https://supabase.com/docs/guides/storage/serving/image-transformations).

## 10. Carrito y WhatsApp

### 10.1. Estado y persistencia

Guardar en `localStorage` bajo `catalogo.cart.v1`:

```json
{
  "schemaVersion": 1,
  "updatedAt": "fecha UTC ISO-8601",
  "items": [
    {
      "productId": "UUID",
      "variantId": "UUID",
      "quantity": 2,
      "lastSeenPriceCents": 1299,
      "displaySnapshot": {
        "name": "Nombre guardado para reconocer la línea",
        "size": "M",
        "color": "Negro"
      }
    }
  ]
}
```

El objeto anterior define el formato; no es un producto semilla. El snapshot local es solo ayuda visual: nunca es la fuente autorizada del precio, nombre o disponibilidad del mensaje.

- Caducidad: 30 días exactos desde la última modificación del carrito. Leerlo no renueva el plazo.
- Máximo 30 variantes distintas, cantidad 1–99 por línea.
- Misma `variantId`: sumar cantidades sin superar 99; informar cuando se alcance el límite. Otra variante: otra línea.
- Permitir aumentar, disminuir, eliminar línea y vaciar con confirmación.
- Contador de cabecera = suma de cantidades; total = suma de subtotales válidos en centavos.
- Sin sincronización entre dispositivos ni vínculo con una cuenta.
- Sincronizar entre pestañas del mismo navegador con el evento `storage`.
- Datos corruptos, versión desconocida o caducidad: reiniciar e informar de que no se pudo recuperar el carrito anterior.
- Si `localStorage` está bloqueado, mantener el carrito en memoria y avisar de que se perderá al cerrar o recargar.
- Abrir WhatsApp no vacía el carrito.

### 10.2. Revalidación

Consultar al backend al abrir el carrito y antes de copiar o abrir WhatsApp. Usar una única petición para todas las líneas. Revalidar también antes de añadir una variante.

| Resultado | Comportamiento |
|---|---|
| Todo vigente | Actualizar información y calcular importes. |
| Precio cambió | Mostrar precio anterior y nuevo, actualizar total y exigir «Aceptar precios actualizados». No abrir WhatsApp en ese primer intento. |
| Producto retirado o agotado | Conservar línea identificable, marcarla no disponible y excluirla del total válido; bloquear WhatsApp hasta retirarla. |
| Variante retirada | Mismo tratamiento; no sustituir por otra talla/color automáticamente. |
| Producto cambió de nombre | Mostrar el nombre actual; identidad estable, sin exigir confirmación específica. |
| Fallo de conexión o Supabase inaccesible | Mostrar «No pudimos comprobar el catálogo. Inténtalo de nuevo»; bloquear la preparación confirmada del mensaje. |

La validación no reserva productos ni garantiza que sigan disponibles después. Enviar una cantidad mayor que uno solicita esa cantidad; la tienda la confirma manualmente.

### 10.3. Mensaje exacto

Por cada línea, en el orden del carrito:

```text
Producto: <nombre actual>
Talla: <talla>
Color: <color>
Cantidad: <entero>
Precio unitario: <importe con dos decimales> USD
Subtotal: <importe con dos decimales> USD
```

Omitir por completo Talla o Color cuando el atributo sea `null`. Separar productos con una línea en blanco. No incluir nombre del comprador, teléfono del comprador, dirección, correo, número de pedido, enlaces, código de producto ni campos adicionales. El total general se muestra en la web; el mensaje incorpora únicamente los subtotales pedidos por el usuario.

Ejemplo de cálculo, exclusivamente para pruebas:

```text
Producto: Camiseta de prueba
Talla: M
Color: Negro
Cantidad: 2
Precio unitario: 12,99 USD
Subtotal: 25,98 USD

Producto: Perfume de prueba
Cantidad: 1
Precio unitario: 20,00 USD
Subtotal: 20,00 USD
```

### 10.4. Apertura y alternativas

Usar el número devuelto por la validación final de la publicación activa para construir `https://wa.me/<numeroSoloDigitos>?text=<encodeURIComponent(mensaje)>`. El número se configura en formato internacional, pero se eliminan `+` y separadores al construir `wa.me`.

Usar navegación de la pestaña actual después de validar para evitar bloqueadores de ventanas emergentes. El visitante envía el mensaje desde WhatsApp. La web no muestra «Pedido realizado», «Mensaje enviado» o «Venta confirmada».

Límite preventivo propio: URL final de 1.800 caracteres. No es una afirmación del máximo oficial de WhatsApp. Si se supera, mostrar el mensaje completo, «Copiar listado completo» y «Abrir WhatsApp» sin texto precargado, con indicación de pegarlo. Nunca truncar ni omitir productos. Si la API de portapapeles falla, ofrecer un área seleccionable y la instrucción de copiar manualmente.

Un fallo de apertura no se puede detectar con fiabilidad en todos los dispositivos; conservar siempre la alternativa de copiar y el número visible cuando exista. Véase [la ayuda oficial de WhatsApp](https://faq.whatsapp.com/5913398998672934/).

## 11. Valoraciones: experiencia y reglas de negocio

La selección 19-A se interpreta como aprobación previa. La única información aportada por el visitante es una puntuación entera de 1 a 5. No se exige cuenta, nombre, correo, texto ni comprobante de compra.

Flujo:

1. Abrir una ficha públicamente disponible.
2. Seleccionar estrellas; la selección se puede cambiar antes de enviar.
3. Pulsar «Enviar valoración» y completar la comprobación antispam cuando se solicite.
4. El servidor valida y guarda la puntuación como pendiente.
5. Mostrar «Gracias. Tu valoración será revisada antes de publicarse».

Una valoración por producto e identificador de navegador. No se permite modificar o eliminar una puntuación desde la interfaz del visitante en esta versión. No presentar este límite como una valoración por persona: otro navegador o borrar datos locales permite otro identificador.

El administrador puede aprobar, rechazar y retirar la aprobación, pero no cambiar las estrellas recibidas. No hay respuestas públicas. La media es la suma de puntuaciones aprobadas dividida por su cantidad. Mostrar una cifra decimal mediante redondeo aritmético; si no hay aprobadas, «Sin valoraciones». La ordenación usa el valor sin redondear.

Al ocultar un producto, conservar sus puntuaciones internamente, pero no mostrar su ficha de valoración pública. Al volver a estar disponible, las aprobadas vuelven a contarse. La moderación tiene efecto en las consultas dinámicas siguientes; el HTML de resumen se actualiza al publicar.

## 12. Información del negocio, mapa y horarios

### 12.1. Campos editables

Nombre comercial (2–80 caracteres o vacío), descripción (hasta 2.000), dirección exacta (hasta 250), teléfono adicional, correo de contacto opcional, WhatsApp, Instagram, Facebook, TikTok, URL para mapa incrustado, URL de ubicación compartida, estado de atención y horario semanal. Localidad, ciudad y país se muestran con los valores confirmados y no se convierten en un sistema multitienda.

Al vaciar un campo opcional se elimina su enlace público después de publicar. Los placeholders son ayudas de interfaz, no cadenas como `TU_TELEFONO` persistidas como contactos reales.

WhatsApp: aceptar `+` opcional y separadores visuales, normalizar a dígitos; 8–15 dígitos, primero distinto de cero. Validar formato no demuestra que el número tenga una cuenta de WhatsApp; se verifica abriendo un chat durante la puesta en marcha.

Enlaces externos: solo HTTPS; redes limitadas a sus dominios oficiales y perfiles. Rechazar `javascript:`, `data:`, HTML y URLs con credenciales. Contacto por correo usa un enlace `mailto:` validado, sin implementar envío de correo.

### 12.2. Mapa

Usar la URL `src` de «Compartir → Insertar un mapa» de Google Maps, no una integración facturada de Google Maps Platform. El panel acepta únicamente la URL, nunca un iframe o HTML arbitrario. Permitir origen `https://www.google.com` y ruta `/maps/embed` con el formato de enlace compartido; rechazar `/maps/embed/v1/` que pertenece a otro mecanismo con clave.

El mapa se carga al pulsar «Ver mapa», en un contenedor de 320 px de alto y ancho completo, con título accesible. «Cómo llegar» abre la URL de ubicación configurada, restringida a `google.com/maps` o `maps.app.goo.gl`. Si falta alguna URL, omitir solo la acción correspondiente. Si el mapa externo falla, conservar la dirección y el enlace disponible.

Referencia: [compartir e insertar un mapa desde Google Maps](https://support.google.com/maps/answer/7101463).

### 12.3. Horarios

Estado `closed_temporarily` inicial: mostrar que el local está cerrado independientemente de la hora. Estado `weekly_schedule`: calcular atención con el horario configurado en `America/Havana`.

Cada día admite cerrado o un intervalo `HH:mm–HH:mm` de apertura/cierre del mismo día. Apertura debe ser menor que cierre; no admitir intervalos que crucen medianoche en esta versión. Para activar `weekly_schedule` debe haber al menos un día con intervalo válido. La evaluación usa fecha/hora del servidor e interpretación de la zona horaria, incluyendo sus cambios estacionales; no un desplazamiento UTC fijo.

Cerrar físicamente la tienda no bloquea consultas por WhatsApp cuando el número está configurado. El texto debe aclarar que la atención y cualquier compra se confirmarán en ese canal.

### 12.4. Condiciones informativas y privacidad

Texto funcional de compra: «Los precios se muestran en USD. Esta web prepara una solicitud por WhatsApp. La tienda confirmará disponibilidad, cantidad, pago y condiciones de entrega antes de la venta». No inventar políticas de devolución, garantías, plazos de reparto ni métodos de pago concretos.

La página de privacidad explica el carrito local de 30 días, el identificador local para evitar puntuaciones repetidas, las puntuaciones almacenadas y el uso de Supabase, Cloudflare Turnstile, Google Maps al abrirlo y WhatsApp al contactar. No añade analítica ni afirma que los proveedores no procesan datos técnicos. El contacto para consultas es el WhatsApp real cuando esté configurado. No incluir un banner de consentimiento publicitario sin que existan tecnologías publicitarias.

## 13. Administración y edición concurrente

### 13.1. Productos

Lista paginada de 24 registros, con búsqueda por nombre y filtros de estado administrativo: borrador nuevo, publicado disponible, publicado agotado y retirado. Cada fila/tarjeta muestra nombre, portada, precio, cantidad de variantes disponibles, cambios pendientes y acciones «Editar» y «Retirar/Restablecer».

El formulario permite editar los campos del producto, categorías múltiples, fotografías y variantes. Ofrece «Guardar borrador» y «Volver». Guardar confirma persistencia del borrador, no publicación. Un borrador incompleto puede guardarse si contiene al menos un nombre válido; la publicación exige todas las reglas de la sección 6.

Al pulsar «Publicar cambios» se presenta la lista de productos incluidos y validaciones. Los borradores incompletos nunca publicados quedan fuera y se identifican explícitamente como excluidos; una edición inválida de un producto ya publicado bloquea la publicación hasta corregirla, sin despublicarlo por accidente. Un producto nuevo completo y no retirado se incluye, aunque todas sus variantes estén agotadas; su ficha existe pero no aparece en el catálogo.

No se ofrecen duplicación, importación, exportación ni edición masiva. Puede eliminarse definitivamente un borrador nunca publicado y sin referencias; la acción exige confirmación. Un producto publicado se retira y no se borra físicamente desde la interfaz.

### 13.2. Disponibilidad y retirada

Los interruptores disponible/agotado y retirar/restablecer guardan un cambio operativo inmediatamente, independiente de «Guardar borrador». Mostrar «Cambio aplicado a la disponibilidad» solo al confirmar el servidor. Si falla, restaurar el estado previo visible y mostrar error.

Las variantes aún no publicadas pueden guardar disponibilidad, pero siguen sin ser públicas. Restablecer un producto que conserva una entrada completa en la publicación activa puede devolverlo al catálogo si tiene una variante disponible. Si la publicación activa solo conserva su aviso de retirado, requiere publicar de nuevo.

### 13.3. Categorías, negocio y valoraciones

Categorías y negocio guardan borradores de configuración y se aplican tras publicar. La revisión de puntuaciones se aplica directamente y no necesita recompilar. El panel de puntuaciones muestra producto, estrellas, fecha en hora de La Habana, estado y acciones. No muestra el identificador técnico del navegador.

### 13.4. Conflictos y protección de trabajo

Cada entidad editable tiene una revisión entera. Guardar envía `expectedRevision`. Si otra sesión la cambió, devolver `EDIT_CONFLICT`; no sobrescribir. Mostrar «Este registro cambió en otra sesión. Recarga para ver la versión actual» y conservar el texto local para que pueda recuperarse antes de recargar.

Advertir al salir de un formulario con cambios locales sin guardar. Una publicación captura una versión estable; cambios guardados durante la compilación quedan pendientes para la siguiente. Deshabilitar envíos duplicados durante una operación y mantener claves de idempotencia en publicación.

## 14. Arquitectura y modelo de datos

### 14.1. Componentes y versiones

| Componente | Decisión |
|---|---|
| Frontend | Astro 7 estable, salida `static`. |
| Construcción | Vite 8 integrado en Astro; no generar otro proyecto Vite. |
| Estilos | Tailwind CSS 4 mediante `@tailwindcss/vite`. |
| Lenguaje | TypeScript en modo estricto. |
| Interactividad | Módulos TypeScript y APIs del navegador; no añadir React, Vue ni otro framework de UI. |
| Runtime de construcción | Node.js 22.23.4, fijado en `.nvmrc` y Pages. |
| Paquetes | npm; versiones exactas resueltas en `package-lock.json`; despliegues con `npm ci`. |
| Backend | Supabase Postgres, Auth, Storage y Edge Functions. |
| Cliente Supabase | `@supabase/supabase-js` 2 estable, versión exacta fijada. |
| Validación | Esquemas compartidos de Zod 4, fijado, usados en navegador y funciones. |
| Protección de formularios | Cloudflare Turnstile Free. |
| Código | Un repositorio GitHub privado `catalogo-tienda`. |
| Alojamiento | Un proyecto Cloudflare Pages Free; subdominio `pages.dev`. |

La resolución inicial instala la última revisión estable dentro de las versiones mayores fijadas, la registra de forma exacta y entrega el lockfile. No actualizar dependencias automáticamente en cada despliegue ni usar versiones preliminares. La versión de Vite viene determinada por Astro, no por una instalación independiente.

Astro 7 incorpora Vite 8. Su salida estática no necesita adaptador; el adaptador Cloudflare actual está destinado a Workers para renderizado en servidor. Por ello no instalar `@astrojs/cloudflare` ni utilizar endpoints SSR de Astro en este proyecto Pages. Fuentes: [Astro 7](https://astro.build/blog/astro-7/), [adaptador Cloudflare](https://docs.astro.build/en/guides/integrations-guide/cloudflare/), [requisitos de instalación](https://docs.astro.build/en/install-and-setup/) y [Tailwind](https://docs.astro.build/en/guides/styling/).

### 14.2. Responsabilidades

Astro genera HTML, metadatos, rutas y recursos estáticos. El navegador gestiona filtros, carrito, galería y formularios. Supabase decide autorización, lectura pública válida, disponibilidad y escrituras. La compilación consulta una publicación congelada, no las tablas editables. Ningún secreto administrativo se distribuye al navegador.

La tienda depende de conexión para validar el catálogo. El HTML puede contener una versión anterior para buscadores; la interfaz de compra permanece en estado de verificación hasta recibir datos operativos. No mostrar primero un precio antiguo como vigente para corregirlo después.

### 14.3. Entidades y restricciones

Todas las fechas técnicas se almacenan como `timestamptz` en UTC. Todos los IDs de entidades son UUID. Campos comunes en tablas editables: `created_at`, `updated_at`, `revision bigint` desde 1. Ningún timestamp o permiso se acepta como verdad por venir del cliente.

| Tabla | Campos principales y restricciones |
|---|---|
| `public.products` | `id`, `name`, `description`, `gender`, `price_cents integer`, `slug unique`, `variant_mode`, `ever_published boolean`, revisión. Contenido borrador, protegido. |
| `public.categories` | `id`, `parent_id nullable`, `name`, `slug unique`, `position integer >=0`, `is_active`, revisión. Profundidad máxima 2. |
| `public.product_categories` | PK compuesta `product_id, category_id`; FK a ambas tablas. |
| `public.variants` | `id`, `product_id`, `size nullable`, `color nullable`, `position`, `is_retired` (exclusión del borrador, sin efecto operativo inmediato), revisión. Unicidad por producto y combinación normalizada, considerando iguales los `null`. |
| `public.product_images` | `id`, `product_id`, `detail_path`, `thumb_path`, dimensiones/tamaños de ambos archivos y `position` 0–2; posición única por producto. |
| `public.business_settings` | Una fila `id=1`; campos de la sección 12, horario JSON validado, estado y revisión. |
| `private.product_runtime` | `product_id` PK/FK, `is_hidden boolean` inicial falso, revisión y `updated_at`. |
| `private.variant_runtime` | `variant_id` PK/FK, `is_available boolean` inicial falso, revisión y `updated_at`. |
| `private.catalog_releases` | `id`, `source_revision`, `snapshot jsonb`, `snapshot_hash`, `status`, `deployment_id/url`, `created_by`, fechas, error resumido, `reconcile_attempts integer`, `cron_job_id` y clave de idempotencia única. |
| `private.site_state` | Una fila; `active_release_id nullable`, `pending_release_id nullable`, `draft_revision bigint`. |
| `private.admin_account` | Una cuenta autorizada, vinculada a `auth.users`, protegida fuera de la API pública. |
| `private.ratings` | `id`, `product_id`, `score smallint check 1..5`, `voter_hash`, `status pending/approved/rejected`, fechas. Unique `product_id,voter_hash`. |
| `private.rate_limits` | Clave técnica, inicio de ventana, duración, contador y caducidad; sin datos de comprador. |

Crear FKs sin borrados en cascada que destruyan valoraciones o identidades publicadas. Para tablas de relación sin identidad histórica, permitir limpieza controlada. Las revisiones y `draft_revision` se incrementan dentro de las mismas transacciones que guardan contenido; los cambios de disponibilidad no reescriben un snapshot.

Índices mínimos: FKs de categorías/variantes/imágenes; unicidad de slugs; `(product_id,status)` y unicidad de votante en puntuaciones; claves de ventanas de rate limiting; estados y fecha de publicaciones. Validar filtros con parámetros; no concatenar SQL recibido del navegador.

### 14.4. Contrato del snapshot

JSON validado con `schemaVersion:1`, `releaseId`, `sourceRevision`, `createdAt`, `settings`, `categories`, `products` y `tombstones`. Cada producto contiene únicamente campos públicos, categorías, variantes con IDs estables, imágenes y precio. El snapshot captura también disponibilidad para generar metadatos iniciales; las consultas operativas posteriores la sustituyen por su valor actual.

`tombstones` contiene solo ID y slug de productos retirados que tuvieron URL, para generar el aviso sin contenido de compra. No incluye contraseñas, claves, correo de Auth, identificadores de votantes ni borradores incompletos excluidos.

Tamaño máximo serializado UTF-8: 10 MiB. Si se supera, la publicación falla antes de desplegar, con diagnóstico. Es un límite de implementación, no una estimación del tamaño de la tienda. Calcular SHA-256 sobre serialización canónica determinista; compilación y backend usan el mismo procedimiento.

Conservar el snapshot activo y el pendiente durante la publicación. Tras activar y comprobar el nuevo, eliminar el payload de versiones anteriores y limpiar objetos no referenciados. Puede conservarse hasta 30 días un registro técnico pequeño de ID/estado/fecha/error sin contenido del catálogo. No ofrecer restauración histórica de datos ni tratar estos registros como backups.

### 14.5. Contratos públicos

Implementar cuatro RPC de lectura, autorizadas para `anon` y `authenticated` pero con proyección pública restringida:

| RPC | Entrada | Salida |
|---|---|---|
| `catalog_list` | Búsqueda, listas de filtros, rango, orden y página; tamaño fijo 24. | `releaseId`, `serverTime`, `items`, `total`, `page`, `pageSize`, `facets`. |
| `catalog_product` | Slug único. | `releaseId`, `serverTime`, `product` completo o `null` y código `NOT_AVAILABLE`/`NOT_FOUND`. |
| `catalog_validate_cart` | Hasta 30 pares `productId,variantId,quantity`. | `releaseId`, `serverTime`, `whatsappNumber` vigente y, por línea, identidad, estado, nombre/atributos actuales, precio, subtotal; total válido. |
| `catalog_settings` | Sin parámetros. | Configuración pública de la publicación activa, `releaseId`, `serverTime` y estado de preparación. |

El listado devuelve solo miniatura y resumen; la ficha devuelve todas las fotografías. `catalog_settings` alimenta `/tienda/`, cabecera, pie y cálculo de horarios; la hora del servidor evita depender del reloj del dispositivo. La validación final del carrito devuelve el WhatsApp de la misma publicación usada para precios y nombres, y ese valor sustituye al del HTML, incluso cuando ahora es nulo. Nunca se dirige una solicitud al número antiguo de una página abierta antes de publicar. La configuración pública se vuelve a consultar al recuperar el foco. Los precios siempre son centavos. Los subtotales y sumas se calculan como `bigint` en PostgreSQL y enteros seguros en JavaScript; el máximo permitido de 30 líneas × 99 unidades no supera `Number.MAX_SAFE_INTEGER`. El resumen de puntuaciones solo incluye media y cantidad aprobadas. No devolver las filas privadas de votos.

Sin publicación activa: catálogo vacío con `setupMode=true`, no error técnico. Publicación activa inaccesible o datos inconsistentes: error técnico, no catálogo vacío fingido. Consultas de disponibilidad, validación y RPC públicas sin caché de aplicación; usar `fetch` con `cache:'no-store'` y no Service Worker.

Contratos administrativos transaccionales: `admin_save_product`, `admin_save_category`, `admin_save_business`, `admin_set_variant_availability`, `admin_set_product_hidden`, `admin_moderate_rating`. Cada uno comprueba administrador y revisión esperada. El formulario de producto guarda producto, relaciones y variantes en una transacción; las subidas de archivos previas tienen compensación si la transacción falla.

## 15. Errores, rendimiento, SEO y compatibilidad

### 15.1. Estados obligatorios

| Situación | Presentación y acción |
|---|---|
| Carga de catálogo/ficha | Esqueletos; indicar que se comprueba disponibilidad. No acciones de compra hasta validar. |
| Catálogo inicial vacío | «Estamos preparando el catálogo». |
| Sin coincidencias | «No encontramos productos con estos filtros» y acciones para limpiar. |
| Producto no disponible | Aviso y enlace al catálogo; sin precio ni controles de compra. |
| Carrito vacío | «Tu carrito está vacío» y «Ver catálogo». |
| Supabase caído/pausado | Aviso de indisponibilidad temporal y «Reintentar»; información estática del negocio accesible. |
| Foto no carga | Contenedor neutro con «Imagen no disponible»; no colapsar diseño. |
| Sesión caducada | Volver al login conservando la ruta administrativa, sin exponer datos. |
| Falta WhatsApp | Botón deshabilitado y aviso de configuración pendiente. |
| Fallo de guardado | Mantener formulario; no mostrar éxito. |
| Conflicto de edición | No sobrescribir; pedir recargar y conservar trabajo local. |
| Límite de servicio | Mensaje específico para el administrador; no intentar contratar otro plan. |

Timeout de solicitudes de catálogo: 10 segundos. No reintentar escrituras automáticamente salvo operaciones idempotentes. Las lecturas pueden reintentarse una vez por acción explícita del usuario; no realizar bucles de peticiones cuando un servicio está caído.

Sin JavaScript: mantener información general y un aviso de que catálogo actualizado, carrito y administración requieren activarlo. No habilitar compra sobre HTML cuya disponibilidad no se haya comprobado.

### 15.2. SEO y enlaces compartidos

Cada ficha activa tiene título `<producto> | <tienda>`, descripción derivada de hasta 160 caracteres del texto plano, canonical absoluto, etiquetas Open Graph y Twitter Card con la portada de detalle. No generar imagen social mediante un servicio de pago.

Generar `sitemap.xml` con inicio, tienda y productos disponibles al construir; no incluir admin, carrito, privacidad, filtros, retirados o agotados. Una reposición posterior requiere publicar para incorporar la ficha al sitemap, aunque la aplicación ya pueda mostrarla. Fichas agotadas/retiradas en el momento de construir llevan `noindex,follow`. La siguiente publicación actualiza esas directivas al cambiar el estado.

Canonical de resultados filtrados apunta a `/`; no prometer metadatos diferentes por filtro. Generar datos estructurados `Product` únicamente con nombre, descripción, imágenes y URL reales. En esta versión no generar `Offer` ni `AggregateRating` en JSON-LD para evitar declarar como actuales precio, disponibilidad o valoración operativa que pueden cambiar entre publicaciones. Datos de negocio estructurados omiten dirección exacta y horarios cuando faltan.

`robots.txt` identifica sitemap y excluye rutas administrativas del rastreo; además esas páginas llevan `noindex`. Robots no sustituye a la autorización. Las URLs de vistas previas de despliegue reciben `X-Robots-Tag: noindex,nofollow` mediante una regla de encabezado por hostname distinta del dominio de producción.

No garantizar cambios inmediatos en cachés de WhatsApp, resultados de Google o HTML ya descargado. En clientes conectados, la interfaz usa siempre los datos de la publicación activa y disponibilidad operativa.

### 15.3. Rendimiento y navegadores

- Cargar miniaturas con `loading=lazy` salvo la primera fila visible; dimensiones explícitas para evitar saltos.
- En ficha, cargar portada con prioridad y el resto bajo demanda. No precargar imágenes de todo el catálogo.
- Cargar Turnstile solo en login o cuando el visitante abre el control de valoración.
- Usar fuentes del sistema y SVG locales para iconos.
- Objetivo de transferencia propia inicial: JavaScript público hasta 80 KiB gzip y CSS hasta 35 KiB gzip, excluyendo imágenes y Turnstile externo.
- Compatibilidad de referencia: dos versiones estables más recientes de Chrome, Edge, Firefox y Safari al implementar; Chrome Android y Safari iOS. Probar también Samsung Internet estable disponible en el dispositivo de prueba.
- Verificar a 360×800, 768×1024 y 1440×900; no debe existir desplazamiento horizontal del documento.
- Objetivo Lighthouse móvil, mediana de tres ejecuciones en producción con datos reales representativos, o con fixtures únicamente en un entorno de pruebas explícito: rendimiento >=85, accesibilidad >=95, buenas prácticas >=95 y SEO >=90 cuando el sitio sea indexable. Son criterios de validación del entregable en condiciones medidas, no garantías de velocidad en toda conexión.
- Probar acceso, imágenes, consultas y Turnstile desde una conexión real de La Habana antes de la puesta en marcha comercial.

## 16. Seguridad, autenticación y protección de valoraciones

### Cuenta administrativa y sesión

Existe una sola cuenta administrativa, compartida por las dos personas autorizadas. Ambas pueden mantener sesiones simultáneas. La aplicación registra acciones de esa cuenta, sin atribuirlas a una persona concreta.

- El formulario muestra únicamente **Usuario**, **Contraseña** y la comprobación Turnstile.
- Alias inicial: `admin`. Se normaliza exclusivamente el alias mediante `trim().toLowerCase()`.
- `ADMIN_AUTH_EMAIL` identifica internamente la cuenta de Supabase Auth; la traducción del alias se configura en servidor y no en el bundle público. El formulario no lo pide ni lo acepta como sustituto del alias. Una sesión autenticada puede incluir ese correo en sus claims; no se trata como una credencial secreta.
- La contraseña exige al menos 16 caracteres Unicode y un máximo de 72 bytes UTF-8. Se rechaza lo que exceda ese límite: nunca se recorta, normaliza ni aplica `trim`. El máximo corresponde al límite de Supabase Auth [S1](https://github.com/supabase/auth/blob/master/internal/api/password.go).
- `admin-login` traduce el alias al correo configurado y ejecuta `signInWithPassword`, usando la clave pública y entregando `captchaToken` intacto a Supabase Auth. Auth consume y verifica ese token; la función no lo valida antes en Siteverify.
- Antes de devolver la sesión, comprueba que el UUID autenticado es el único autorizado en `private.admin_account`.
- La sesión se instala con `setSession`; el adaptador administrativo utiliza `sessionStorage` con clave `catalogo.admin.session.v1`, nunca el almacenamiento del carrito. El cliente público de catálogo es una instancia separada con `persistSession=false` y sin refresco de autenticación; no carga la sesión del administrador. `autoRefreshToken=true`, `detectSessionInUrl=false` y JWT de 3.600 segundos.
- Tras 30 minutos sin interacción, o al pulsar «Cerrar sesión», se ejecuta `signOut({scope:'local'})`, se limpia la sesión local y se vuelve al acceso. Esto no cierra la sesión de la otra persona.
- El temporizador local mejora el comportamiento de la interfaz; no constituye una revocación anticipada del JWT en servidor. Se comprueba también al recuperar el foco de la pestaña.
- Registro público, altas anónimas, proveedores sociales, recuperación por correo y SMTP permanecen deshabilitados o sin configurar.

Se conserva la protección y limitación de intentos de Supabase Auth, junto con Turnstile obligatorio. No se añade un bloqueo global permanente de la cuenta activable por visitantes. Los errores 429 de Auth se propagan con `Retry-After`; no se reintenta automáticamente una contraseña.

### Autorización y acceso a datos

`private.admin_account` contiene `user_id UUID PRIMARY KEY REFERENCES auth.users(id)` y `singleton BOOLEAN NOT NULL DEFAULT true UNIQUE CHECK(singleton=true)`. Su modificación corresponde exclusivamente al responsable técnico. La aplicación no ofrece gestión de cuentas.

`private.is_admin()` compara `auth.uid()` con esa fila. RLS está habilitado en todas las tablas del esquema `public`. Tanto SELECT como INSERT, UPDATE y DELETE en `public.products`, `variants`, `categories`, `product_categories`, `product_images` y `business_settings` requieren ese resultado. También lo requieren las escrituras y el listado administrativo de objetos de Storage del bucket correcto. Ser `authenticated` no basta. La descarga pública de imágenes es la excepción declarada del bucket público.

Las tablas `private.product_runtime`, `variant_runtime`, `catalog_releases`, `site_state`, `ratings` y `rate_limits` no están expuestas en la Data API. Una clave privilegiada no vuelve consultable un esquema que no está expuesto: las Edge Functions acceden a él mediante RPC internas situadas en `public`, con ejecución concedida exclusivamente a `service_role`. Estas RPC comprueban invariantes y usan referencias a `private` completamente calificadas. No se expone el esquema privado para resolver esa limitación. Las escrituras operativas se realizan mediante RPC específicas que vuelven a verificar el administrador. Las funciones `SECURITY DEFINER` fijan `search_path=''`, califican los objetos por esquema y tienen permisos de ejecución explícitos; se revoca el permiso general `PUBLIC`.

`catalog_list`, `catalog_product`, `catalog_validate_cart` y `catalog_settings` solo devuelven la publicación activa, combinada con la disponibilidad operativa y los agregados de puntuaciones aprobadas. Nunca devuelven borradores, secretos, identificadores de votante ni puntuaciones individuales. Los procedimientos de inserción interna de votos solo pueden invocarse con identidad de servidor.

La clave pública de Supabase puede aparecer en el navegador. Una clave secreta o `service_role` no puede aparecer en código público, respuestas, variables `PUBLIC_*` ni repositorios: omite RLS [S2](https://supabase.com/docs/guides/getting-started/api-keys).

Las imágenes de un bucket público son accesibles si se conoce su URL. Ocultar o retirar un producto elimina su exposición en la interfaz y consultas públicas, pero no garantiza retirar una imagen de cachés o enlaces previamente compartidos. El bucket solo contiene imágenes comerciales destinadas a publicación.

### Puntuaciones sin cuentas de clientes

Se conserva la revisión previa elegida en la opción 19A. Cada valoración contiene exclusivamente una puntuación entera de 1 a 5, producto, identificador pseudónimo y datos técnicos de estado/fecha. No existen nombre, correo, comentario, fotografías ni respuesta pública del negocio.

1. Al primer intento, generar 32 bytes mediante Web Crypto y guardarlos en `localStorage`, clave `catalogo.rating-token.v1`, codificados en base64url sin relleno: 43 caracteres.
2. `submit-rating` recibe `{productId, score, browserToken, captchaToken}` por POST JSON, máximo 8 KiB. No confía en totales o permisos enviados por el navegador.
3. Calcula `voter_hash=HMAC-SHA256(RATING_PEPPER,browserToken)`; no guarda el token original.
4. Verifica Turnstile en Siteverify con secreto exclusivo de valoraciones, `hostname` autorizado y `action=product_rating`. Un captcha rechazado no crea contadores ni filas en la base de datos. La validación solo ocurre en servidor [S3](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).
5. Tras superar el captcha, aplica ventanas fijas UTC atómicamente en PostgreSQL: máximo 5 envíos verificados por minuto y 20 por día por hash. Limpia oportunistamente contadores con más de dos días; no necesita tareas periódicas.
6. Comprueba que el producto existe en la publicación activa y tiene alguna variante operativamente disponible.
7. Inserta `pending`, con `UNIQUE(product_id,voter_hash)`. No admite cambio posterior del voto por el cliente. Una repetición devuelve 409 y el estado propio existente; nunca incrementa el contador de votos.

La moderación administrativa ofrece aprobar, rechazar y retirar una aprobación, sin editar estrellas. Los estados son `pending`, `approved` y `rejected`. Los agregados se calculan sobre el estado confirmado por la transacción y cuentan exclusivamente `approved`; no se mantiene un contador editable por separado. Sin votos aprobados, la interfaz muestra «Sin valoraciones».

La garantía es un voto por producto e identificador de navegador. Borrar datos o utilizar otro navegador permite generar otro identificador; no se afirma una persona por voto ni compra verificada. Si no se puede conservar el identificador, se deshabilita el envío y se explica que se necesita almacenamiento del navegador. La navegación y el carrito continúan según sus propias reglas.

### Contratos de funciones y errores

| Función | Verificación y permiso |
|---|---|
| `admin-login` | POST; `verify_jwt=false`; alias, contraseña, Turnstile de Auth y UUID autorizado. |
| `submit-rating` | POST; `verify_jwt=false`; validación propia, Siteverify, límites y unicidad. |
| `publish-catalog` | POST; `verify_jwt=true`; además `auth.getUser(token)` y lista administrativa. |
| `publication-status` | GET para consultar estado o POST para «Comprobar estado»; `verify_jwt=true`, usuario y lista administrativa. POST ejecuta la misma lógica de conciliación en servidor, sin devolver el secreto técnico. |
| `build-snapshot` | POST; `verify_jwt=false`; secreto exclusivo `BUILD_SNAPSHOT_TOKEN`, comparado en tiempo constante. |
| `reconcile-publication` | POST; `verify_jwt=false`; secreto distinto `RECONCILE_TOKEN`, sin acceso directo desde JavaScript público. |

Los dos secretos técnicos se transmiten en cabeceras HTTPS, nunca en URL. No se intercambian ni sustituyen por la clave pública. CORS de las funciones permite el origen exacto de producción y `http://localhost:4321` únicamente en desarrollo; CORS no sustituye permisos. Las llamadas técnicas entre servidores sin cabecera Origin se admiten únicamente tras verificar sus credenciales específicas. No se acepta un hostname de preview como origen de operaciones de negocio. Las respuestas incluyen `Cache-Control: no-store`; OPTIONS devuelve 204 y los métodos no admitidos por cada contrato, 405.

| HTTP / código | Resultado |
|---|---|
| 200 | Inicio de sesión correcto; devuelve sesión para `setSession`. |
| 201 | Valoración nueva; `{status:"pending"}`. |
| 400 / `INVALID_INPUT` | Tipo, longitud o valores inválidos. |
| 401 / `INVALID_CREDENTIALS` | «Usuario o contraseña incorrectos», sin distinguir causa. |
| 403 / `CAPTCHA_FAILED` | «No se pudo verificar la solicitud. Inténtalo de nuevo.» |
| 403 / `FORBIDDEN` | Sesión sin permisos administrativos. |
| 404 / `PRODUCT_UNAVAILABLE` | Producto fuera del catálogo disponible. |
| 409 / `ALREADY_RATED` | Incluye únicamente el estado del voto correspondiente al hash presentado. |
| 429 / `RATE_LIMITED` | Incluye `Retry-After` en segundos. |
| 503 / `TEMPORARILY_UNAVAILABLE` | Dependencia caída o error interno; sin detalles sensibles. |

Formato de error: `{error:{code,message},status?}`. Los registros propios solo contienen ID de operación, función, fecha, duración y código; excluyen contraseñas, tokens, cabeceras de autorización, correos internos y cuerpos completos.

### Encabezados y contenido activo

Generar `public/_headers` y verificar en el despliegue: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` y una CSP con `default-src` propio, `object-src` y `frame-ancestors` en `none`, y `base-uri` propio. Permitir scripts exclusivamente propios y `https://challenges.cloudflare.com`; usar hashes de compilación para los bloques inline imprescindibles, incluidos datos estructurados. Permitir conexiones únicamente al origen propio, al host exacto de Supabase y a Turnstile; imágenes propias, `blob:` para previsualización y Storage; frames solo Google Maps y Turnstile. Evitar `unsafe-eval` e inyección de HTML. Comprobar los flujos con la CSP habilitada, no quitarla para corregir un error.

La información del producto se inserta como texto escapado. Los estilos proceden del CSS generado; no aceptar CSS o scripts en campos de administración. Recursos con hash de contenido pueden usar caché inmutable de un año; HTML público debe revalidarse; HTML administrativo y `publication.json` usan `no-store`. Los datos administrativos nunca se incrustan en páginas estáticas.

### Secretos y recuperación manual

Secretos de servidor: `ADMIN_AUTH_EMAIL`, clave secreta de Supabase, secreto Turnstile de valoraciones, `RATING_PEPPER`, `BUILD_SNAPSHOT_TOKEN`, `RECONCILE_TOKEN` y los secretos de publicación definidos en su apartado. Todos los tokens aleatorios propios y `RATING_PEPPER` tienen al menos 32 bytes generados criptográficamente. Mantener `RATING_PEPPER` estable: cambiarlo elimina la posibilidad de reconocer hashes de identificadores anteriores. El secreto Turnstile de acceso se configura en Supabase Auth. Las sitekeys son públicas.

La implementación deberá aportar contratos ejecutables `provision-admin` y `reset-admin`; este documento no afirma que esos scripts ya existan. El primero crea una sola cuenta mediante `auth.admin.createUser({email,password,email_confirm:true})` e instala su UUID. El segundo comprueba ese UUID y llama a `updateUserById` con la nueva contraseña [S4](https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid). Ambos leen la contraseña mediante entrada oculta o variable temporal protegida, sin imprimirla ni pasarla como argumento de consola.

La actualización administrativa de contraseña invalida las sesiones y sus tokens de renovación según el [código de Auth](https://github.com/supabase/auth/blob/master/internal/models/user.go). No debe presentarse como invalidación instantánea de todos los JWT ya emitidos: pueden seguir vigentes hasta una hora. Para detener inmediatamente las operaciones administrativas, el responsable técnico retira temporalmente el UUID de la lista autorizada. Esa retirada por sí sola no revoca sesiones: para una recuperación por compromiso se combina con cambio de contraseña y se espera a que expiren los JWT anteriores antes de reautorizar el UUID. Las sesiones de las dos personas provienen de inicios independientes; nunca se copian sus tokens entre navegadores. No se introduce recuperación por correo ni una segunda cuenta.

### Fuentes de este apartado

- [S1: límite de contraseñas en Supabase Auth](https://github.com/supabase/auth/blob/master/internal/api/password.go).
- [S2: claves y RLS](https://supabase.com/docs/guides/getting-started/api-keys).
- [S3: validación de Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).
- [S4: actualización administrativa de usuarios](https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid).

## 17. Despliegue gratuito y publicación

### Plataforma y contratos de ejecución

El repositorio privado de GitHub se llamará `catalogo-tienda`. La implementación utilizará Astro 7.x, Vite 8 integrado, Tailwind CSS 4, TypeScript y JavaScript nativo; no incorporará React. `.nvmrc` contendrá `22.23.4`. Se versionará `package-lock.json`; la instalación reproducible será `npm ci`. Astro tendrá `output: 'static'`, sin adaptador Cloudflare, SSR ni Pages Functions. El destino será Cloudflare Pages con subdominio gratuito `pages.dev`; Supabase Free alojará datos, autenticación, imágenes y Edge Functions. No se contratará dominio ni se habilitarán servicios de pago, analítica o copias de seguridad.

Fuentes: [Astro 7](https://astro.build/blog/astro-7/), [adaptador y retirada del soporte de Pages](https://docs.astro.build/en/guides/integrations-guide/cloudflare/), [Tailwind en Astro](https://docs.astro.build/en/guides/styling/).

| Comando obligatorio | Contrato |
|---|---|
| `npm ci` | Instalar exactamente las dependencias del lockfile. |
| `npm run check` | Ejecutar comprobación de Astro y TypeScript; cualquier error impide publicar. |
| `npm run test` | Verificar reglas de catálogo, carrito, WhatsApp y publicación. |
| `npm run db:test` | Ejecutar pruebas de migraciones, permisos y RPC contra Supabase local. |
| `npm run build` | Validar y construir el snapshot autorizado; emitir `dist/` y su manifiesto. |

Las migraciones SQL estarán versionadas. Se probarán primero en Supabase local; `supabase db push` se ejecutará explícitamente para producción, nunca como efecto del botón de publicación. La creación y recuperación del administrador usarán los scripts locales definidos en la sección de autenticación.

### Variables y secretos

| Ubicación | Nombre | Valor y alcance |
|---|---|---|
| Pages | `NODE_VERSION` | `22.23.4`. |
| Pages | `PUBLIC_SUPABASE_URL` | URL del proyecto Supabase. Pública. |
| Pages | `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave publicable; los permisos los restringen RLS y las RPC. |
| Pages | `PUBLIC_SITE_URL` | URL HTTPS canónica de producción, sin barra final. |
| Pages | `PUBLIC_TURNSTILE_AUTH_SITEKEY` | Sitekey pública del widget de inicio de sesión. |
| Pages | `PUBLIC_TURNSTILE_RATING_SITEKEY` | Sitekey pública del widget de puntuaciones. |
| Supabase, secreto/configuración | `ADMIN_USERNAME` | `admin`, como alias de acceso inicial. |
| Supabase, configuración protegida | `ADMIN_AUTH_EMAIL` | Correo de la identidad técnica elegida durante el alta; no es un requisito para el formulario del usuario. |
| Supabase, secreto | `APP_SUPABASE_SECRET_KEY` | Clave privilegiada para las RPC internas; nunca se distribuye fuera de servidor y scripts técnicos autorizados. |
| Supabase, configuración | `APP_SUPABASE_PUBLISHABLE_KEY` | Clave pública para autenticar contraseña y llamadas que no necesitan privilegios. |
| Supabase, configuración | `APP_SITE_URL` | Igual al origen HTTPS canónico; lista CORS y hostname autorizado. |
| Supabase, secreto | `TURNSTILE_RATING_SECRET` | Secreto del widget que verifica `submit-rating`. |
| Supabase, secreto | `RATING_PEPPER` | Clave HMAC estable y aleatoria para los identificadores de puntuación. |
| Supabase Auth, configuración CAPTCHA | Secreto del widget de acceso | Se configura en Auth y no se entrega a `submit-rating`; nunca verificar dos veces el mismo token. |
| Pages, secreto | `BUILD_SNAPSHOT_TOKEN` | Token aleatorio de 256 bits, exclusivo para obtener el snapshot de compilación. |
| Pages | `BOOTSTRAP_MODE` | `true` únicamente durante la instalación inicial; después, `false`. |
| Supabase, secretos | `CF_ACCOUNT_ID`, `CF_PAGES_PROJECT` | Identificadores reales de cuenta y proyecto Pages. |
| Supabase, secreto | `CF_API_TOKEN` | Token de la cuenta seleccionada con permiso Pages Write; las funciones limitarán las operaciones al proyecto configurado. |
| Supabase, secreto | `BUILD_SNAPSHOT_TOKEN` | El mismo token exclusivo configurado en Pages. |
| Supabase, secreto y Vault | `RECONCILE_TOKEN` | Token aleatorio independiente para las comprobaciones temporales de Cron. |
| Supabase Vault | `publish_status_url` | URL exacta de la función de comprobación. |

`SUPABASE_URL` es la URL que proporciona el runtime de las funciones. Las variables de la tabla deben figurar en `.env.example` separadas por destino; las sitekeys y la clave publicable no son secretos. Los scripts locales de aprovisionamiento requieren URL y clave privilegiada, y solicitan correo/contraseña de manera interactiva.

Las credenciales privilegiadas de Supabase permanecerán exclusivamente en Supabase y en los scripts administrativos locales que las necesiten. **Nunca habrá una clave `service_role` en Cloudflare, el repositorio o el navegador.** Pages proporciona automáticamente `CF_PAGES_URL`, `CF_PAGES_BRANCH` y `CF_PAGES_COMMIT_SHA`; no se sobrescribirán.

Fuentes: [variables de compilación](https://developers.cloudflare.com/pages/configuration/build-configuration/), [API para crear despliegues](https://developers.cloudflare.com/api/resources/pages/subresources/projects/subresources/deployments/methods/create/).

### Instalación inicial, en orden

1. Crear las cuentas gratuitas, el repositorio privado y un proyecto Supabase. No activar mejoras de plan, cargos automáticos ni complementos de pago.
2. Instalar Node según `.nvmrc`; ejecutar `npm ci`, `npm run check`, `npm run test` y `npm run db:test`. Las pruebas de base de datos usarán únicamente la instancia local.
3. Vincular Supabase, aplicar las migraciones y desplegar sus Edge Functions. Habilitar `pg_cron`, `pg_net` y Vault para el seguimiento temporal; crear las RPC, grants y RLS antes de exponer datos. Crear el bucket `product-images` público, MIME `image/webp` y límite por objeto de 300 KiB; aplicar las políticas administrativas. Crear el administrador mediante el procedimiento local. Desactivar altas públicas y acceso anónimo de Auth, fijar JWT de 3.600 segundos y configurar los secretos.
4. Crear dos widgets Turnstile gratuitos, uno para Auth y otro para puntuaciones. Registrar después el hostname final de Pages en ambos; usar las claves oficiales de prueba únicamente en local. Configurar el secreto del primero en Supabase Auth y el del segundo en la función de puntuación. Crear Pages conectado al repositorio, rama de producción `main`, directorio raíz del repositorio, salida `dist` y comando de compilación `npm ci && npm run check && npm run build`.
5. Configurar las variables y realizar una única compilación con `BOOTSTRAP_MODE=true`. Solo en este modo puede faltar `PUBLIC_SITE_URL`; se omiten canonical y sitemap. Las siguientes compilaciones exigen URL canónica válida. Generará administración y una página genérica «Catálogo en preparación», sin productos de ejemplo, datos ficticios ni acceso a snapshots pendientes.
6. Anotar la URL real `pages.dev`, establecer `PUBLIC_SITE_URL`, configurar los orígenes autorizados y cambiar `BOOTSTRAP_MODE=false`. El script rechazará bootstrap si Supabase ya indica una publicación activa; una consulta fallida no habilitará esa excepción.
7. Desactivar las compilaciones automáticas de producción y establecer las ramas de previsualización en «None». Los siguientes despliegues, incluidos cambios de código, se solicitarán mediante el flujo controlado de publicación de `main`.
8. Configurar el token de Pages y probar la publicación real, su consulta de estado y la continuidad al cerrar el navegador. Un despliegue rechazado o marcado `skipped` no se considerará completado.
9. Introducir los datos reales del negocio desde administración. Nombre, WhatsApp y mapa pueden estar vacíos durante la configuración. Los productos publicados y disponibles pueden consultarse con los placeholders y `noindex`; la falta de WhatsApp deshabilita solo el contacto, no todo el catálogo. No se inventarán datos para superar la validación.

Mientras falten nombre o WhatsApp se enviará `noindex` en las páginas públicas y el sitemap no incluirá productos. La primera publicación comercial generará los metadatos definitivos. El horario de apertura de la tienda física no cierra el catálogo online.

Fuente: [control de despliegues por rama](https://developers.cloudflare.com/pages/configuration/branch-build-controls/).

### Borradores, publicación y disponibilidad

`public.products`, `public.variants`, categorías, relaciones, imágenes y configuración contendrán contenido editable protegido. Guardar nombre, descripción, precio, imágenes o dimensiones incrementará `private.site_state.draft_revision`; no cambiará el contenido público.

`private.catalog_releases` almacenará el snapshot JSONB inmutable, su hash, `source_revision`, estado e identificadores del despliegue. `private.site_state` conservará `active_release_id` y `pending_release_id`. Solo las RPC públicas autorizadas expondrán el snapshot activo.

La disponibilidad de `private.variant_runtime.is_available` y la retirada mediante `private.product_runtime.is_hidden` tendrán efecto operativo independiente. Las RPC de listado, ficha y carrito combinarán la publicación activa con estos valores actuales. Un producto retirado o sin ninguna variante publicada disponible no aparecerá en listado, búsqueda o filtros.

El snapshot incluirá productos publicados disponibles y agotados para conservar sus rutas. Excluirá el contenido comercial de los retirados y mantendrá sus identidades como referencias para páginas genéricas de indisponibilidad. Restablecer un retirado cuyo contenido ya no figure en el snapshot activo exigirá publicarlo de nuevo. El slug quedará fijado tras su primera publicación.

### Secuencia del botón «Publicar cambios»

1. `publish-catalog` verificará el JWT y la condición de administrador en el servidor. Una transacción impedirá publicaciones simultáneas, validará datos y congelará contenido, revisión y hash en una nueva publicación `queued`. La misma clave de idempotencia devuelve el intento existente sin repetir el POST a Cloudflare; otra clave mientras haya un pendiente recibe 409. Registrar antes de llamar la fecha de solicitud y la correlación `catalog-release:<UUID>`.
2. La función solicitará `POST /accounts/{account_id}/pages/projects/{project_name}/deployments` con `branch=main`. Guardará `deployment_id` y `deployment_url`; ningún `200` inicial significará «publicado». Vincular el intento con metadatos verificables del despliegue cuando la API los admita. Si se pierde la respuesta de creación, consultar los despliegues del proyecto: solo asociar uno si se identifica inequívocamente por rama, correlación/commit, intervalo y exclusividad del flujo. Una coincidencia dudosa mantiene `needs_attention`; nunca se resuelve creando otro despliegue a ciegas.
3. La compilación llamará a `build-snapshot`, autenticada con `BUILD_SNAPSHOT_TOKEN`, indicando `CF_PAGES_URL` y la rama. El servidor comprobará su correspondencia con la publicación pendiente. Admitirá reintentos durante un máximo de 30 segundos si la asociación inicial aún se está guardando; después fallará. No seleccionará otro snapshot como sustituto.
4. El build generará fichas, metadatos, sitemap y `publication.json` con `releaseId` y `snapshotHash`. La ausencia de snapshot válido abortará el build; nunca producirá una tienda vacía como recuperación silenciosa.
5. `reconcile-publication` consultará el despliegue asociado y el origen fijo `APP_SITE_URL`; no aceptará una URL de comprobación proporcionada por el navegador. Exigirá etapa `deploy`, estado `success` y coincidencia del manifiesto servido desde la URL canónica de producción mediante una consulta sin caché. `publication.json` tendrá `Cache-Control: no-store`.
6. Una transacción activará ese snapshot y limpiará `pending_release_id`, siempre que ID pendiente, hash y despliegue sigan coincidiendo exactamente. Si ya está activo, devolver éxito idempotente. Si el pendiente cambió, no activar ni limpiar otro intento. Las modificaciones posteriores a `source_revision` seguirán pendientes para otra publicación.
7. Se eliminará el payload de la publicación anterior y se limpiarán imágenes sin referencias en borradores, publicación activa o pendiente. No existirá historial recuperable, rollback de contenidos ni copia de seguridad. Los metadatos de intentos fallidos no conservarán payloads históricos.

Durante el proceso solo coexistirán el contenido activo y el candidato necesario. El candidato pasará a ser público cuando Cloudflare sirva su HTML, aunque la activación de Supabase tarde algo más; no se tratará como contenido secreto. La publicación entre ambos proveedores no es una transacción atómica. El catálogo seguirá leyendo la versión activa hasta completar la activación, evitando enlazar productos nuevos antes de disponer de sus páginas.

Fuente: [consulta del estado de despliegue](https://developers.cloudflare.com/api/resources/pages/subresources/projects/subresources/deployments/methods/get/).

### Comprobaciones temporales y errores

Al iniciar una publicación se programará un trabajo Supabase Cron cada minuto, autenticado mediante secretos de Vault. El panel consulta `publication-status` por GET cada 5 segundos mientras está visible; esa lectura no vuelve a llamar a Cloudflare ni incrementa el contador automático. «Comprobar estado» usa POST y la lógica idempotente de reconciliación. El trabajo se llama `catalog-publication-<releaseId>` y despacha desde SQL; incrementa `reconcile_attempts` antes del HTTP para contabilizar también funciones que no respondan. Continuará si se cierra administración. Tras terminar se desprogramará. Después de 60 comprobaciones automáticas sin resultado definitivo se desprogramará, marcará `needs_attention` y conservará el pendiente bloqueando otra publicación. «Comprobar estado» revisará el mismo despliegue. Solo una acción explícita «Reanudar comprobaciones» desde `needs_attention` concede otros 60 despachos y programa otra vez ese trabajo; leer el estado no reinicia el presupuesto. Nunca se inicia otro despliegue automáticamente.

| Resultado | Acción obligatoria |
|---|---|
| Datos inválidos | Mostrar campos afectados; no solicitar build. |
| Rechazo inequívoco antes de crear despliegue, o `failure`, `canceled` o `skipped` confirmados sin despliegue candidato servido | Marcar `failed`, limpiar `pending_release_id`, eliminar payload candidato y desprogramar Cron en una transacción; mantener versión activa y borradores. |
| Resultado de solicitud desconocido | Conciliar el despliegue existente; `needs_attention` si no puede identificarse. |
| Despliegue aún pendiente o consulta temporalmente fallida | Mantener bloqueo y seguimiento limitado. |
| HTML desplegado; activación pendiente | Reintentar activación idempotente, sin recompilar. |
| Límite gratuito alcanzado | Mantener última publicación y mostrar el impedimento; no contratar capacidad. |

Fuente: [programar Edge Functions con Cron y Vault](https://supabase.com/docs/guides/functions/schedule-functions).

### Frescura y límites gratuitos

Las lecturas operativas usarán `no-store`, sin Service Worker ni caché persistente del catálogo. Se validará disponibilidad al entrar, recuperar el foco y antes de agregar o preparar WhatsApp. Si falla la consulta, no se presumirá disponibilidad. «Inmediato» significa la siguiente validación conectada: el HTML, SEO y vistas previas externas pueden conservar datos hasta otra publicación o recarga del tercero. No se promete un `404` HTTP inmediato.

Pages Free permite 500 builds mensuales, una compilación simultánea, 20 minutos por compilación y 20.000 archivos. Supabase Free incluye 500 MB de base de datos, 1 GB de archivos, 5 GB de transferencia sin caché y 5 GB con caché, y 500.000 invocaciones de Edge Functions. Son cuotas sujetas a las condiciones del proveedor, no una promesa de tráfico soportado. Supabase documenta pausa tras una semana de inactividad. Se acepta esa condición; no habrá tareas para impedirla. Si el proyecto se pausa, el responsable técnico lo reactiva desde el panel del proveedor, cuando este permita hacerlo, y comprueba catálogo, acceso y puntuaciones. No se promete recuperación de datos eliminados, dado que no se han solicitado backups. No se harán builds periódicos ni por cada cambio de disponibilidad.

Fuentes: [límites de Pages](https://developers.cloudflare.com/pages/platform/limits/), [planes de Supabase](https://supabase.com/pricing).

## 18. Estructura del repositorio y contrato de entrega técnica

La futura implementación debe entregar estos componentes. Su enumeración no afirma que ya se hayan programado en esta fase.

| Ubicación | Responsabilidad |
|---|---|
| `src/pages/` | Rutas Astro públicas y administrativas especificadas. |
| `src/components/` | Cabecera, tarjetas, filtros, galería, estados, controles y formularios. |
| `src/layouts/` | Estructuras pública y administrativa; metadatos. |
| `src/styles/global.css` | Tailwind y variables del sistema visual. |
| `src/lib/contracts/` | Tipos, esquemas y validaciones compartidas. |
| `src/lib/catalog/` | Cliente de RPC y normalización de consultas. |
| `src/lib/cart/` | Persistencia, cálculo entero y construcción del mensaje. |
| `src/lib/admin/` | Sesión, formularios y control de conflictos. |
| `scripts/` | Descarga de snapshot, validación de build, alta/recuperación administrativa. |
| `supabase/migrations/` | Esquema, restricciones, RLS, RPC, almacenamiento y publicación. |
| `supabase/functions/` | Funciones Edge y utilidades de autorización compartidas. |
| `supabase/seed.sql` | Solo categorías y configuración inicial confirmadas. |
| `supabase/tests/` | Verificaciones de reglas y permisos en la instancia local. |
| `tests/unit/` | Importes, variantes, filtros, persistencia y mensaje. |
| `tests/e2e/` | Recorridos esenciales de visitante y administrador. |
| `public/` | Iconos, encabezados y recursos estáticos; sin secretos ni datos reales de prueba. |
| `.env.example` | Nombres de variables y valores de ejemplo inequívocamente no funcionales. |
| `README.md` | Instalación, desarrollo, publicación, tareas técnicas y verificación. |
| `package.json`, `package-lock.json`, `.nvmrc` | Comandos y versiones reproducibles. |

Versionar el código y migraciones; ignorar `.env*` reales, temporales de construcción y snapshots descargados. Se permite versionar `.env.example`. Los secretos no se incluyen en los mensajes de error de compilación.

### 18.1. Desarrollo local

Herramientas: Node fijado, npm, Git, Supabase CLI fijada como dependencia de desarrollo y un runtime de contenedores compatible. La elección del runtime local no obliga a contratar un servicio cloud. Mantener documentación para Windows, que puede usar WSL2 si la herramienta de contenedores elegida lo requiere.

La implementación debe permitir esta secuencia desde la raíz del repositorio:

```bash
npm ci
npx supabase start
npx supabase db reset
npm run dev
```

`npm run dev` inicia Astro en `http://localhost:4321` y usa Supabase local. Las funciones se ejecutan con el comando documentado `npx supabase functions serve`, en otra terminal. Los secretos locales viven en un archivo ignorado por Git. `db reset` se documenta exclusivamente para local: destruye y recrea esa base de pruebas, nunca es un paso de producción.

En desarrollo se genera un snapshot temporal desde los datos locales mediante `npm run snapshot:local`. Este comando no lee ni publica producción. Los comandos de prueba pueden crear productos ficticios solo en local y deben eliminarlos al terminar. Una build de Pages sin snapshot autorizado falla; no usa fixtures como alternativa.

Contratos de scripts complementarios:

| Script | Acción | Estado |
|---|---|---|
| `npm run dev` | Desarrollo Astro local. | Implementado. |
| `npm run snapshot:local` | Preparar snapshot desde Supabase local. | Implementado. Genera, verifica y activa la publicación local. |
| `npm run provision-admin` | Alta inicial única con contraseña introducida de forma oculta. | Implementado. |
| `npm run reset-admin` | Cambio manual de contraseña de la cuenta autorizada. | Implementado. Queda verificar el acceso con la nueva contraseña. |
| `npm run test:e2e` | Recorridos Playwright contra entorno local o de prueba explícito. | Pendiente. |
| `npm run preview` | Servir `dist/` localmente para inspección. | Implementado. |

`npm run test` usa Vitest; `npm run test:e2e` usa Playwright. Las pruebas SQL se ejecutan mediante la CLI de Supabase en local. Deben comprobar resultados y permisos reales; no se exige un porcentaje arbitrario de cobertura.

## 19. Criterios de aceptación

La primera versión se considera implementada cuando cumple todos los criterios siguientes. Los productos e importes de ejemplo son fixtures de prueba, no datos de la tienda.

La columna «Estado actual» sigue la leyenda del [seguimiento](#0-seguimiento-de-implementación). La cobertura indicada corresponde a pruebas presentes en el repositorio.

### 19.1. Catálogo, presentación y navegación

| ID | Prueba | Resultado exigido | Estado actual |
|---|---|---|---|
| CAT-01 | Abrir sin nombre, contactos o mapa reales. | Placeholders previstos; ningún teléfono, enlace o marcador ficticio funcional. | Implementado. Hay textos previstos para los campos vacíos. |
| CAT-02 | Abrir con estado físico cerrado y WhatsApp real. | Aviso de cierre; catálogo y consultas siguen disponibles. | Parcial. Aviso de cierre, catálogo y contacto directo disponibles. Falta la solicitud desde el carrito. |
| CAT-03 | Producto asignado a Ropa y a una subcategoría. | Aparece una vez; coincide con ambas selecciones y con el padre correspondiente. | Implementado. Hay cobertura SQL de la combinación de categorías. |
| CAT-04 | Buscar `CAMISETA` y después `camiseta`. | Mismos resultados; sin diferencias por mayúsculas. | Implementado. La búsqueda normaliza mayúsculas. |
| CAT-05 | Buscar una palabra con y sin tilde y equivalencias pullover/t-shirt. | Resultados consistentes con la normalización declarada. | Implementado. Hay cobertura SQL de tildes, espacios y equivalencias. |
| CAT-06 | Combinar categoría, talla, género y rango de precio. | AND entre dimensiones, OR dentro de cada una; límites de precio inclusivos. | Implementado. Hay cobertura SQL para filtros combinados y precio inclusivo. |
| CAT-07 | Filtrar una talla presente únicamente en una variante agotada. | El producto no coincide por esa talla. | Implementado. Hay cobertura SQL para tallas agotadas. |
| CAT-08 | Ordenar productos con empate. | Resultado estable según reglas, también al cambiar de página. | Implementado. Hay desempate estable y cobertura SQL de orden y paginación. |
| CAT-09 | Producto sin puntuaciones al ordenar por valoración. | Va después de productos con puntuaciones aprobadas. | Implementado en lectura y ordenación con fixtures. El envío y la moderación siguen pendientes. |
| CAT-10 | Cambiar filtro desde página 3 y usar atrás del navegador. | Filtro nuevo vuelve a página 1; atrás restaura el estado anterior. | Implementado. La URL conserva la consulta y el código restaura el historial. Queda probar el recorrido en navegador. |
| CAT-11 | Marcar agotada la última variante disponible. | Producto desaparece en la siguiente revalidación; no se puede añadir ni preparar WhatsApp. | Parcial. La variante agotada oculta el producto en la siguiente consulta. Falta el recorrido de carrito y WhatsApp. |
| CAT-12 | Agotar solo una combinación manteniendo otra disponible. | Producto visible; combinación agotada deshabilitada. | Implementado. La ficha deshabilita opciones incompatibles o agotadas. |
| CAT-13 | Abrir URL antigua de producto retirado. | Aviso de indisponibilidad; no se exponen controles de compra. | Implementado. Las rutas retiradas conservan el aviso de indisponibilidad. |
| CAT-14 | Agregar perfume sin talla ni color. | No aparecen selectores vacíos ni valores «N/A». | Parcial. La ficha oculta las dimensiones ausentes. Falta añadir el producto al carrito. |
| CAT-15 | Abrir en anchos 360, 768 y 1440 px. | Navegación y administración utilizables; sin desbordamiento horizontal. | Por verificar. Comprobar catálogo, ficha y administración a los tres anchos. |
| CAT-16 | Cambiar modo de variantes en borrador, publicar y restaurar una combinación histórica. | El borrador no agota variantes públicas; activar excluye las retiradas; restaurar reutiliza el ID. | Implementado. Se conserva la identidad histórica y se aplican las variantes de la versión activa. |

### 19.2. Imágenes, carrito y WhatsApp

| ID | Prueba | Resultado exigido | Estado actual |
|---|---|---|---|
| IMG-01 | Subir tres fotografías desde un móvil. | Se guardan optimizadas; la primera es portada; reordenación funcional. | Por verificar. El editor optimiza y reordena las fotos. Falta la prueba desde un móvil real. |
| IMG-02 | Intentar añadir una cuarta fotografía. | Rechazo claro sin desplazar o borrar las anteriores. | Implementado. El editor rechaza una selección que supere tres fotos. |
| IMG-03 | Subir archivo incompatible o demasiado grande. | Error antes de subir; formato/tamaño permitido explicado. | Implementado. El editor valida formato y límites antes de subir. |
| IMG-04 | Fallo en la segunda versión de una foto. | No aparece una referencia incompleta ni se pierde la foto anterior. | Por verificar. Simular el fallo de la segunda subida y comprobar la referencia anterior y la limpieza. |
| CAR-01 | Agregar dos veces la misma variante y otra talla. | La primera suma cantidades; la otra queda en una línea independiente. | Implementado; suma cubierta por prueba unitaria. |
| CAR-02 | Calcular 3 × 12,99 USD. | Subtotal 38,97 USD exacto; sin errores decimales. | Implementado; comprobado mediante SQL y prueba unitaria. |
| CAR-03 | Recargar antes de 30 días desde la última modificación. | Carrito conservado; la lectura no extiende la caducidad. | Implementado; pruebas unitarias y recarga en navegador con respuesta simulada. |
| CAR-04 | Simular 30 días cumplidos o JSON corrupto. | Reinicio controlado y aviso; sin excepción no gestionada. | Implementado; casos cubiertos por prueba unitaria. |
| CAR-05 | Publicar un precio distinto con un carrito antiguo. | Mostrar cambio y exigir aceptar antes de abrir WhatsApp. | Implementado; comprobación en navegador con respuesta simulada. Falta publicación real. |
| CAR-06 | Retirar una variante que permanece en el carrito. | Línea marcada no disponible; continuación bloqueada hasta quitarla. | Implementado; comprobado con Supabase local y producto inexistente. Falta probar retirada real. |
| CAR-07 | Abrir WhatsApp con dos productos válidos. | Mensaje completo con los seis campos aplicables; sin datos del comprador ni pedido guardado. | Implementado; falta comprobar apertura en dispositivo real. |
| CAR-08 | Incluir perfume sin dimensiones. | Mensaje sin líneas Talla/Color para ese producto. | Implementado; omisión de atributo cubierta por prueba unitaria. |
| CAR-09 | Volver de WhatsApp. | Carrito intacto; ningún descuento de stock ni estado de venta confirmada. | Implementado; falta comprobar retorno desde WhatsApp real. |
| CAR-10 | Superar la longitud preventiva de URL. | Copia completa y apertura sin texto; nunca truncar productos. | Implementado; en navegador con respuesta simulada se comprobó el listado completo de 25 productos. Falta verificar apertura real. |
| CAR-11 | Faltar número de WhatsApp. | Carrito utilizable; botón de contacto deshabilitado y texto previsto. | Implementado; falta comprobar con productos disponibles. |
| CAR-12 | Supabase inaccesible durante validación. | No utilizar los importes locales como validación vigente. | Implementado; se comprobó en navegador mediante fallo de red simulado. |
| CAR-13 | Cambiar o eliminar WhatsApp mientras un carrito está abierto. | La validación utiliza el número vigente o bloquea el contacto si es nulo; nunca usa el antiguo. | Implementado; falta comprobar el cambio entre publicaciones. |

### 19.3. Valoraciones, permisos y administración

| ID | Prueba | Resultado exigido | Estado actual |
|---|---|---|---|
| VAL-01 | Enviar estrellas sin cuenta ni información personal. | Solo puntuación y antispam; estado pendiente. | Pendiente. |
| VAL-02 | Enviar 0, 6, 2,5 o un dato no numérico. | Rechazo del servidor; no cambia el promedio. | Parcial. Hay una restricción de puntuación en la base. Falta validar la solicitud de envío en servidor. |
| VAL-03 | Turnstile inválido, caducado o de hostname incorrecto. | No se registra una puntuación. | Pendiente. |
| VAL-04 | Repetir voto desde el mismo identificador. | Un único registro; respuesta controlada, sin aumentar contador. | Parcial. Hay unicidad por producto e identificador. Falta validar y responder al voto repetido. |
| VAL-05 | Aprobar 4 y 5 estrellas y mantener otra pendiente. | Media 4,5 y contador 2; pendiente excluida. | Parcial. El agregado excluye puntuaciones pendientes. Falta la acción de aprobación. |
| VAL-06 | Rechazar una puntuación antes aprobada. | Deja de participar en promedio y ordenación. | Parcial. El agregado solo incluye aprobadas. Falta la acción de rechazo. |
| ADM-01 | Iniciar sesión con alias y contraseña válidos desde dos dispositivos. | Ambos funcionan simultáneamente; cerrar uno no cierra el otro. | Por verificar. Comprobar dos dispositivos y cierre independiente de sesión. |
| ADM-02 | Introducir correo interno en lugar del alias o credenciales erróneas. | Mensaje genérico de credenciales incorrectas. | Implementado. El acceso comprueba alias y credenciales. |
| ADM-03 | Usuario sin sesión consulta tablas de borradores o escribe productos. | Acceso rechazado; ningún dato privado. | Implementado. Los permisos y las pruebas SQL protegen los borradores. |
| ADM-04 | Sesión autenticada cuyo UUID no sea el autorizado. | No tiene permisos de administrador, tampoco por llamada directa a API. | Implementado. Hay cobertura SQL para una identidad autenticada sin permiso. |
| ADM-05 | Intentar insertar directamente en puntuaciones. | Rechazo; solo la función autorizada puede insertar tras validación. | Parcial. La tabla de votos es privada. Falta la función autorizada de envío. |
| ADM-06 | Dos sesiones editan el mismo producto. | La segunda no sobrescribe una revisión cambiada sin advertencia. | Implementado. Se comprueba la revisión y se conserva el formulario ante conflicto. |
| ADM-07 | Recuperar manualmente la contraseña. | Nueva contraseña funciona; no se envía correo ni se crea otra cuenta. | Por verificar. Existe `npm run reset-admin`. Falta validar el acceso posterior con la nueva contraseña. |
| ADM-08 | Inspeccionar código generado y tráfico público anónimo. | Sin claves privilegiadas, secretos de publicación o filas privadas de votantes. | Por verificar. Revisar los artefactos del build publicado y el tráfico anónimo. |
| ADM-09 | Intentar introducir HTML ejecutable o URL `javascript:`. | Tratamiento como texto o rechazo; no ejecución. | Implementado. El contenido se trata como texto y se validan las URL. |

### 19.4. Publicación, costes y puesta en marcha

| ID | Prueba | Resultado exigido | Estado actual |
|---|---|---|---|
| PUB-01 | Guardar producto nuevo completo sin publicar. | No aparece públicamente ni enlaza una ficha inexistente. | Implementado en local. El listado y la ficha excluyen borradores nuevos. |
| PUB-02 | Publicar y consultar durante el proceso. | Catálogo sigue con la versión activa hasta verificar despliegue y manifiesto. | Parcial. El flujo local comprueba las fichas y el manifiesto antes de activar. Falta la verificación del despliegue remoto. |
| PUB-03 | Cambiar un borrador durante la compilación. | Build congelado no cambia; edición queda pendiente para otra publicación. | Implementado en local. Los cambios posteriores siguen pendientes. |
| PUB-04 | Doble clic o dos sesiones solicitan publicar. | Un solo intento pendiente y un solo despliegue asociado. | Parcial. El flujo local bloquea otro intento y reutiliza la clave de idempotencia. Falta asociar un despliegue de Pages. |
| PUB-05 | Fallar compilación. | Se conserva la versión activa; no aparece «Publicado». | Implementado en local. Una compilación fallida conserva la versión activa. |
| PUB-06 | Desplegar HTML y fallar activación de base de datos. | Reconciliación idempotente del mismo intento; sin recompilar a ciegas. | Parcial. El comando local puede retomar una activación interrumpida. Falta reconciliar despliegues de Pages. |
| PUB-07 | Cerrar el panel durante publicación. | Seguimiento temporal continúa y se detiene al finalizar o alcanzar el límite. | Parcial. El comando local puede continuar con el panel cerrado. Falta el seguimiento remoto con Cron. |
| PUB-08 | Exceder 60 comprobaciones sin estado definitivo. | `needs_attention`; no se lanza otro despliegue automáticamente. | Pendiente. |
| PUB-09 | Tocar disponibilidad sin publicar. | Efecto en la siguiente consulta conectada; no consume un build. | Implementado en local. La disponibilidad se consulta sin recompilar. |
| PUB-10 | Examinar HTML de ficha disponible y sitemap tras publicación. | Título, descripción, imagen y URL reales; rutas excluidas no listadas. | Parcial. El build local genera metadatos y sitemap con origen canónico. Falta aplicar la condición de nombre comercial y WhatsApp y verificar el despliegue. |
| PUB-11 | Cambiar nombre de producto ya publicado. | Mantiene slug; carrito identifica el mismo producto. | Parcial. El slug publicado se conserva. Falta verificar identidad y precio desde el carrito. |
| PUB-12 | Alcanzar cuota o pausa del plan gratuito. | Estado honesto y recuperación manual; ninguna contratación automática. | Pendiente. |
| PUB-13 | Revisar recursos contratados y aplicación. | Solo planes gratuitos; no dominio comprado, analítica, backups ni exportación. | Pendiente de comprobar al configurar los servicios de producción. |
| PUB-14 | Comprobar en móvil y escritorio la consulta de WhatsApp. | Se abre el número real y el usuario puede enviar el texto correcto. | Pendiente. Depende del flujo del carrito y del número real. |

Las comprobaciones de WhatsApp no deben enviar mensajes de prueba sin autorización del responsable del número; abrir el enlace y revisar el texto es suficiente para verificar el formato. Los datos de ejemplo solo se usan en local o en un entorno de pruebas explícito.

## 20. Orden de implementación y condición de finalización

1. **Base técnica:** repositorio, versiones, estilos, configuración y navegación.
2. **Datos y permisos:** migraciones, seed de categorías/negocio, RLS, RPC y cuenta administrativa.
3. **Administración:** productos, variantes, imágenes desde móvil, categorías y negocio.
4. **Publicación:** snapshots, integración Pages, estado, reconciliación y bootstrap.
5. **Catálogo:** fichas, filtros, buscador, paginación, estados y SEO.
6. **Carrito:** persistencia, revalidación, importes y WhatsApp.
7. **Valoraciones:** estrellas, protección, límites y aprobación.
8. **Validación y puesta en marcha:** criterios de aceptación, revisión en móvil y publicación de datos reales.

Para aceptar la implementación, debe existir código ejecutable, migraciones reproducibles, scripts técnicos documentados, todas las variables identificadas, ninguna credencial en el repositorio, pruebas relevantes aprobadas y verificación de la publicación. Un listado de funcionalidades marcado como terminado sin demostrar estos resultados no constituye entrega completa.

Los únicos datos de negocio que permanecen abiertos son valores de configuración: nombre/identidad comercial, descripción, dirección exacta, mapa, horario futuro, contactos y redes. También se rellenarán los identificadores reales que emitan GitHub, Cloudflare y Supabase durante el alta. No quedan a elección del implementador las reglas de variantes, precio, visibilidad, carrito, valoración, cuenta compartida o publicación.

El responsable debe completar un número de WhatsApp válido antes de presentar la web como canal operativo de consultas. La configuración inicial con placeholders es un estado permitido y comprobable. La ausencia de backups, estadísticas e importación/exportación es una decisión de alcance y no una tarea pendiente.

## 21. Referencias y vigencia

Documentación primaria consultada el 28 de noviembre de 2026. Las cuotas y compatibilidades pertenecen a los proveedores y pueden cambiar; cualquier cambio que impida cumplir coste cero debe tratarse como una revisión de esta especificación, no como autorización para contratar.

- [Astro 7 y Vite 8](https://astro.build/blog/astro-7/).
- [Requisitos de instalación de Astro](https://docs.astro.build/en/install-and-setup/).
- [Tailwind en Astro](https://docs.astro.build/en/guides/styling/).
- [Adaptador Cloudflare y soporte de Pages](https://docs.astro.build/en/guides/integrations-guide/cloudflare/).
- [Límites de Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/).
- [Configuración de builds de Pages](https://developers.cloudflare.com/pages/configuration/build-configuration/).
- [Control de builds por rama](https://developers.cloudflare.com/pages/configuration/branch-build-controls/).
- [Crear un despliegue de Pages](https://developers.cloudflare.com/api/resources/pages/subresources/projects/subresources/deployments/methods/create/).
- [Consultar un despliegue de Pages](https://developers.cloudflare.com/api/resources/pages/subresources/projects/subresources/deployments/methods/get/).
- [Planes y cuotas de Supabase](https://supabase.com/pricing).
- [Transformaciones de imágenes en Supabase](https://supabase.com/docs/guides/storage/serving/image-transformations).
- [Seguridad por filas en Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security).
- [Claves de API de Supabase](https://supabase.com/docs/guides/getting-started/api-keys).
- [Contraseña y autenticación de Supabase](https://supabase.com/docs/guides/auth/passwords).
- [Crear usuario desde administración](https://supabase.com/docs/reference/javascript/auth-admin-createuser).
- [Actualizar usuario desde administración](https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid).
- [Sesiones de Supabase](https://supabase.com/docs/guides/auth/sessions).
- [Seguridad de Edge Functions](https://supabase.com/docs/guides/functions/auth).
- [Cron y Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions).
- [Planes de Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/plans/).
- [Validación de Turnstile en servidor](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).
- [Compartir e insertar mapas de Google Maps](https://support.google.com/maps/answer/7101463).
- [Click to chat de WhatsApp](https://faq.whatsapp.com/5913398998672934/).

Los límites de interfaz, el diseño, los campos y las reglas de este documento son decisiones del proyecto; no se atribuyen como requisitos de esos proveedores.

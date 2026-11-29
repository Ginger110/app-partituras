// Especificación OpenAPI 3 de la API (se sirve en /api-docs con Swagger UI y en /api-docs.json)

const DESCRIPCION = `
## Introducción
API REST de **ScorePulse (App Partituras)**, una plataforma colaborativa para catalogar partituras musicales y calcular su
**dificultad dinámica** a partir de las calificaciones de la comunidad. La usa el frontend (React) y responde siempre en **JSON**.

## Dónde vive cada dato (dos bases de datos)
| Base | Servicio | Contenido |
|---|---|---|
| **Relacional** | TiDB Cloud (compatible con MySQL), AWS us-east-1 | Tablas \`usuarios\` y \`usuario_instrumentos\`: identidad, credenciales, rol y perfil |
| **NoSQL** | MongoDB Atlas, AWS us-east-1 | Colecciones \`obras\`, \`catalogos\`, \`partituras\`, \`ratings\` y \`biblioteca\` (repertorio y guardados) |
| **Archivos** | Backblaze B2 (bucket privado, API compatible con S3), US East | PDF de las partituras. MongoDB guarda solo sus metadatos en \`partituras.archivo\` |

Los documentos de MongoDB guardan el **id del usuario** (el mismo ObjectId de 24 caracteres que es la PK de \`usuarios\` en TiDB).
Las **consultas entre ambas bases** se resuelven en la API: primero se leen los documentos en MongoDB y luego, en **una sola**
consulta SQL (\`WHERE id IN (...)\`), los datos actuales de sus usuarios en TiDB. Cada endpoint indica qué base usa con la etiqueta **BD**.

## Autenticación y autorización
Autenticación con **JWT en una cookie** \`HttpOnly\`: \`POST /auth/login\` o \`POST /auth/register\` responden con la cabecera
\`Set-Cookie: token=...\` y el navegador la envía sola en cada solicitud. El token **no** viaja en el cuerpo de la respuesta ni queda
en \`localStorage\`, así que el JavaScript de la página no puede leerlo. Expira según \`JWT_EXPIRES_IN\` (24 h por defecto) y
\`POST /auth/logout\` la elimina. En cada acción protegida la API verifica la firma del token **y** que el usuario siga existiendo en TiDB.

**Probar desde esta página:** ejecuta \`POST /auth/login\` con *Try it out* (por ejemplo \`camila.rojas@example.com\` / \`partituras123\`);
como Swagger se sirve desde el mismo dominio que la API, las siguientes solicitudes ya llevan la cookie.

* **Público (sin sesión):** lectura del catálogo — listado, búsqueda, filtros, facetas, ficha de partitura, ratings, obras, catálogos y \`/health\`.
* **Requiere sesión** (marcado con candado): subir partituras, calificar, repertorio, favoritos y perfil (\`/usuarios/me/**\`).
  Editar el precio o eliminar una partitura solo lo puede hacer quien subió la obra o un moderador.
* Rol **moderador**: además puede eliminar ratings, cambiar el nivel o eliminar usuarios y ejecutar \`/admin/estructura\`. Sin el rol responde **403**.

## Errores
Todos los errores tienen la forma \`{ "error": { "codigo": "...", "mensaje": "..." } }\`. El mensaje es genérico: el detalle técnico
(errores de MongoDB o SQL) solo queda en el registro del servidor.

| HTTP | Código | Significado |
|---|---|---|
| 400 | ID_INVALIDO, PARAMETRO_INVALIDO, DATOS_INVALIDOS, JSON_INVALIDO, VALIDACION_BD, ARCHIVO_INVALIDO | Id mal formado, parámetro fuera de rango, datos faltantes, JSON inválido o datos que no cumplen las reglas de la BD |
| 401 | TOKEN_REQUERIDO, TOKEN_EXPIRADO, CREDENCIALES_INVALIDAS, USUARIO_NO_ENCONTRADO | No hay sesión, expiró, credenciales incorrectas o la cuenta ya no existe |
| 403 | TOKEN_INVALIDO, SIN_PERMISO, ADMIN_DESHABILITADO | Cookie inválida, falta el rol/autoría, o las operaciones de estructura están deshabilitadas |
| 404 | *_NO_ENCONTRADA, ARCHIVO_NO_ENCONTRADO, RUTA_NO_ENCONTRADA | El recurso o la ruta no existe |
| 409 | DUPLICADO, EMAIL_REGISTRADO, YA_EN_REPERTORIO, YA_EN_FAVORITOS, USUARIO_DEMO_PROTEGIDO, NO_AUTOELIMINAR, DDL_NO_PERMITIDO | Viola un índice/clave única o una regla de negocio |
| 413 | ARCHIVO_MUY_GRANDE | El PDF supera el tamaño máximo (\`MAX_PDF_MB\`, 25 MB) |
| 500 | ERROR_INTERNO | Error inesperado |
| 503 | BD_NO_DISPONIBLE, ALMACENAMIENTO_NO_CONFIGURADO | La base relacional o el bucket no están disponibles (\`/health\` indica cuál falla) |

## Límites y cuotas
* La API **no implementa límites propios por cliente** (rate limiting).
* **TiDB Cloud Starter** (gratuito): cuota mensual de almacenamiento y de *Request Units*; la API abre como máximo \`DB_POOL_SIZE\` conexiones (5 por defecto).
* **MongoDB Atlas M0** (gratuito): 512 MB de almacenamiento y un máximo de 100 operaciones por segundo.
* **Backblaze B2** (gratuito): 10 GB de almacenamiento. Cada PDF puede pesar como máximo 25 MB.
* **Render** (plan gratuito): tras un periodo de inactividad el servidor se suspende y la primera solicitud puede tardar más.

## Consideraciones de seguridad
* **Consultas SQL parametrizadas** (\`?\` con \`pool.execute\`): el dato del usuario llega a TiDB como valor, nunca como parte de la instrucción (evita inyección SQL). Los nombres de columna salen de una lista blanca, no del cliente.
* En MongoDB, los ids se exigen como ObjectId, los valores se validan por tipo y rango y el texto de búsqueda se escapa antes de usarse como expresión regular (evita inyección de operadores).
* **Mínimo privilegio:** la API se conecta a TiDB con un usuario que solo tiene SELECT, INSERT, UPDATE y DELETE (sin CREATE, ALTER ni DROP).
* **Acceso por IP:** TiDB y Atlas solo aceptan conexiones desde las IPs de salida de Render (y las de desarrollo), no desde cualquier IP.
* Contraseñas con hash **bcrypt** (los usuarios semilla conservan scrypt); nunca se devuelven en las respuestas.
* Cookie de sesión \`HttpOnly\`, y en producción \`Secure\`, \`SameSite=None\` y \`Partitioned\` (CHIPS), porque el front y la API están en dominios distintos.
* **Archivos:** bucket **privado** (cifrado en reposo por B2), con una llave de aplicación limitada a ese bucket. Se aceptan solo PDF (se revisa la firma \`%PDF-\` del contenido, no solo la extensión). La descarga usa **enlaces firmados que vencen en 5 minutos** y exige sesión; la clave interna del archivo nunca se expone.
* CORS restringido al dominio del front (\`CORS_ORIGIN\`) con \`credentials: true\`.
* Conexiones a TiDB y Atlas cifradas con TLS. Credenciales y \`JWT_SECRET\` en variables de entorno (\`.env\` no se sube al repositorio).
* Los ids de las respuestas son strings; la API nunca expone el hash de contraseña.
`;

// --- helpers ---
const ref = (n) => ({ $ref: `#/components/schemas/${n}` });
const json = (schema, example) => ({ 'application/json': { schema, ...(example !== undefined ? { example } : {}) } });
const resp = (description, schema, example) => ({ description, ...(schema ? { content: json(schema, example) } : {}) });
const errResp = (description, codigo) => resp(description, ref('Error'), { error: { codigo, mensaje: description } });
const pid = (name = 'id', description = 'Id de la partitura (ObjectId de 24 caracteres hex)') =>
  ({ name, in: 'path', required: true, description, schema: { type: 'string', pattern: '^[0-9a-fA-F]{24}$' }, example: '65a104000000000000000005' });
// Marcador de "requiere sesión": al final se reemplaza por security cookieAuth + respuesta 401
const demo = { __requiereToken: true };
const e401 = errResp('No hay sesión, expiró o la cuenta no existe', 'TOKEN_REQUERIDO');
// Etiqueta de la base que usa cada endpoint (se antepone a la descripción)
const BD = { mongo: '**BD:** MongoDB', tidb: '**BD:** TiDB (relacional)', ambas: '**BD:** MongoDB + TiDB (consulta entre ambas bases)' };
const body = (schema, example, description) => ({ required: true, ...(description ? { description } : {}), content: json(schema, example) });

const EJ_PARTITURA = {
  archivo: { nombre: 'libertango-general.pdf', tamano_bytes: 482113, subido_en: '2026-11-28T18:00:00.000Z' },
  id: '65a104000000000000000005', id_obra: '65a102000000000000000004', nombre: 'Libertango - Partitura general',
  obra_nombre: 'Libertango', autor_obra: 'Astor Piazzolla', instrumentacion: 'Cuarteto de cuerdas', estilo: 'Tango',
  arreglo: 'Versión para cuarteto', arreglista: 'Lucía Herrera', transcriptor: null, editor: 'Cuerdas del Sur',
  url: 'https://partituras.example.com/pdf/libertango-general.pdf', info: 'Partitura general del arreglo para dos violines, viola y violonchelo.',
  precio: 4490, dificultadEstimada: 5.5, dificultadCalculada: 6.3, totalRatings: 1,
  dificultadSumas: { suma_ponderada: 29.5, suma_pesos: 4.56 }, creada_en: '2026-11-02T00:00:00.000Z',
};
const EJ_USUARIO = {
  id: '65a101000000000000000001', nombre: 'Camila Rojas', email: 'camila.rojas@example.com', rol: 'usuario', estilo: 'Clásico',
  nivel_tecnico: 5.5, nivel_base: 5.5, instrumento_principal: 'Piano', instrumentos_secundarios: [],
  link_portafolio: 'https://portafolio.example.com/camila', avatar_url: 'https://ui-avatars.com/api/?name=Camila+Rojas', bio: 'Estilo preferido: Clásico.',
};
const EJ_PERFIL = { ...EJ_USUARIO, estadisticas: { repertorio: 3, favoritos: 2, ratings: 4, obras_subidas: 1 } };

const e400 = errResp('Datos o parámetros inválidos', 'DATOS_INVALIDOS');
const e403 = errResp('El usuario no tiene el rol moderador', 'SIN_PERMISO');
const e404 = (c, m) => errResp(m, c);
const e409 = errResp('Registro duplicado', 'DUPLICADO');

const paths = {
  '/partituras': {
    get: {
      tags: ['Partituras'], summary: 'Buscar y filtrar el catálogo',
      description: '**BD:** MongoDB. Consulta con operadores `$regex` (búsqueda), `$in` (instrumentos y estilos), `$lte` (dificultad máxima) y `$gt`/igualdad (precio). Reemplaza al JOIN partitura-obra de la Etapa 1: el nombre y compositor de la obra viajan dentro de cada partitura.',
      parameters: [
        { name: 'q', in: 'query', description: 'Texto a buscar en título, obra, compositor o instrumentación (sin distinguir mayúsculas)', schema: { type: 'string' }, example: 'libertango' },
        { name: 'instrumentos', in: 'query', description: 'Instrumentaciones separadas por coma', schema: { type: 'string' }, example: 'Piano solo,Dos pianos' },
        { name: 'estilos', in: 'query', description: 'Estilos separados por coma', schema: { type: 'string' }, example: 'Tango,Jazz' },
        { name: 'maxDificultad', in: 'query', description: 'Dificultad calculada máxima (1 a 10)', schema: { type: 'number', minimum: 1, maximum: 10 }, example: 6 },
        { name: 'tipoPrecio', in: 'query', schema: { type: 'string', enum: ['todos', 'gratis', 'pago'], default: 'todos' } },
        { name: 'orden', in: 'query', schema: { type: 'string', enum: ['popularidad', 'dificultad_asc', 'dificultad_desc', 'recientes'], default: 'popularidad' } },
      ],
      responses: { 200: resp('Lista de partituras', { type: 'array', items: ref('Partitura') }, [EJ_PARTITURA]), 400: errResp('Parámetro inválido', 'PARAMETRO_INVALIDO'), 500: errResp('Error del servidor', 'ERROR_INTERNO') },
    },
    post: {
      tags: ['Partituras'], summary: 'Subir una partitura (CU03)',
      description: '**BD:** MongoDB. Publica una partitura asociada a una **obra nueva** (`modo: obra_nueva`) o a una **obra existente** (`modo: existente`). Publicar cuenta como un primer rating "igual a mi nivel" del usuario. (INSERT de la Etapa 1)',
      parameters: [demo],
      requestBody: body({ type: 'object', required: ['instrumentacion'], properties: {
        modo: { type: 'string', enum: ['obra_nueva', 'existente'] }, id_obra: { type: 'string', description: 'Requerido si modo = existente' },
        nombre_obra: { type: 'string' }, autor_obra: { type: 'string' }, nombre_partitura: { type: 'string' }, estilo: { type: 'string' },
        instrumentacion: { type: 'string' }, arreglo: { type: 'string' }, arreglista: { type: 'string' }, transcriptor: { type: 'string' },
        editor: { type: 'string' }, url: { type: 'string', description: 'Enlace externo. Opcional si después se sube el PDF con POST /partituras/{id}/archivo' }, info: { type: 'string' }, precio: { type: 'integer', minimum: 0 }, dificultadEstimada: { type: 'number', minimum: 1, maximum: 10 },
      } }, { modo: 'obra_nueva', nombre_obra: 'Nocturno Op. 9 No. 2', autor_obra: 'Frédéric Chopin', estilo: 'Romántico', instrumentacion: 'Piano solo', url: 'https://imslp.org/nocturno.pdf', precio: 0, dificultadEstimada: 6.5 }),
      responses: { 201: resp('Partitura creada', { type: 'object', properties: { partitura: ref('Partitura'), obra_creada: { type: 'boolean' }, obra_id: { type: 'string' } } }),
        400: e400, 404: e404('OBRA_NO_ENCONTRADA', 'No existe la obra seleccionada'), 401: e401 },
    },
  },
  '/partituras/facetas': { get: {
    tags: ['Partituras'], summary: 'Opciones de filtro con conteos',
    description: '**BD:** MongoDB. Consulta con **GROUP BY** (`$group` dentro de `$facet`): cuántas partituras hay por instrumentación y por estilo, y un resumen de precios. Alimenta el panel de filtros.',
    responses: { 200: resp('Facetas', ref('Facetas'), { instrumentaciones: [{ valor: 'Piano solo', cantidad: 2 }], estilos: [{ valor: 'Tango', cantidad: 3 }], precio: { total: 13, minimo: 2490, maximo: 5990, promedio: 3790 } }) } } },
  '/partituras/{id}': {
    get: { tags: ['Partituras'], summary: 'Ficha de una partitura', description: BD.mongo, parameters: [pid()],
      responses: { 200: resp('Partitura', ref('Partitura'), EJ_PARTITURA), 400: errResp('Id inválido', 'ID_INVALIDO'), 404: e404('PARTITURA_NO_ENCONTRADA', 'No existe una partitura con ese id') } },
    delete: { tags: ['Partituras'], summary: 'Eliminar una partitura', description: '**BD:** MongoDB. DELETE de la Etapa 1. Solo quien subió la obra o un moderador (si no, **403**). Como MongoDB no tiene claves foráneas, la API elimina también sus ratings, sus entradas de biblioteca, la quita de los catálogos y borra su PDF del bucket.', parameters: [pid(), demo],
      responses: { 200: resp('Eliminada', { type: 'object', properties: { mensaje: { type: 'string' }, limpieza: { type: 'object' } } }, { mensaje: 'Partitura eliminada.', limpieza: { ratings: 1, biblioteca: 2, catalogos: 1, archivo: 1 } }), 400: errResp('Id inválido', 'ID_INVALIDO'), 404: e404('PARTITURA_NO_ENCONTRADA', 'No existe una partitura con ese id') } },
  },
  '/partituras/{id}/archivo': {
    post: { tags: ['Archivos (bucket)'], summary: 'Subir el PDF de la partitura',
      description: '**Almacenamiento:** Backblaze B2 (API S3) + **BD:** MongoDB. Recibe el PDF en `multipart/form-data` (campo `archivo`, máx. 25 MB), comprueba que el contenido empiece con `%PDF-`, lo guarda en el bucket privado con la clave `partituras/{id}/{uuid}.pdf` y registra sus metadatos en `partituras.archivo`. Si ya había un PDF, lo reemplaza y borra el anterior del bucket. Solo quien subió la obra o un moderador.',
      parameters: [pid(), demo],
      requestBody: { required: true, content: { 'multipart/form-data': { schema: { type: 'object', required: ['archivo'], properties: { archivo: { type: 'string', format: 'binary', description: 'Archivo PDF' } } } } } },
      responses: { 201: resp('PDF guardado', { type: 'object', properties: { mensaje: { type: 'string' }, partitura: ref('Partitura') } }),
        400: errResp('No es un PDF válido', 'ARCHIVO_INVALIDO'), 403: errResp('Solo quien subió la obra o un moderador', 'SIN_PERMISO'), 404: e404('PARTITURA_NO_ENCONTRADA', 'No existe una partitura con ese id'),
        413: errResp('El PDF supera los 25 MB', 'ARCHIVO_MUY_GRANDE'), 503: errResp('Almacenamiento no disponible', 'ALMACENAMIENTO_NO_CONFIGURADO') } },
    get: { tags: ['Archivos (bucket)'], summary: 'Enlace de descarga del PDF',
      description: '**Almacenamiento:** Backblaze B2. Requiere sesión. Devuelve un **enlace firmado** (GET de S3 prefirmado) que vence en 5 minutos; el navegador descarga el archivo directo desde el bucket, sin pasar por la API.',
      parameters: [pid(), demo],
      responses: { 200: resp('Enlace temporal', { type: 'object', properties: { url: { type: 'string' }, expira_en: { type: 'string', format: 'date-time' }, nombre: { type: 'string' }, tamano_bytes: { type: 'integer' } } },
        { url: 'https://s3.us-east-005.backblazeb2.com/scorepulse-partituras-bucket/partituras/65a1.../9f3c....pdf?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=300&X-Amz-Signature=...', expira_en: '2026-11-28T19:05:00.000Z', nombre: 'Clair de lune.pdf', tamano_bytes: 482113 }),
        404: errResp('La partitura no tiene PDF', 'ARCHIVO_NO_ENCONTRADO') } },
    delete: { tags: ['Archivos (bucket)'], summary: 'Eliminar el PDF de la partitura',
      description: '**Almacenamiento:** Backblaze B2 + **BD:** MongoDB. Borra el objeto del bucket y quita `archivo` de la partitura. Solo quien subió la obra o un moderador.',
      parameters: [pid(), demo],
      responses: { 200: resp('PDF eliminado', { type: 'object', properties: { mensaje: { type: 'string' }, partitura: ref('Partitura') } }), 403: e403, 404: errResp('La partitura no tiene PDF', 'ARCHIVO_NO_ENCONTRADO') } },
  },
  '/partituras/{id}/precio': { put: { tags: ['Partituras'], summary: 'Actualizar el precio', description: '**BD:** MongoDB. UPDATE de la Etapa 1. Solo quien subió la obra o un moderador (si no, **403**).', parameters: [pid(), demo],
    requestBody: body({ type: 'object', required: ['precio'], properties: { precio: { type: 'integer', minimum: 0 } } }, { precio: 8000 }),
    responses: { 200: resp('Precio actualizado', null), 400: e400, 404: e404('PARTITURA_NO_ENCONTRADA', 'No existe una partitura con ese id') } } },
  '/partituras/{id}/ratings': {
    get: { tags: ['Ratings'], summary: 'Ratings de una partitura', description: `${BD.ambas}.\n\n1. MongoDB: ratings de la partitura y un resumen con **GROUP BY** (\`$group\`): total, promedio y conteo por valor.\n2. TiDB: en **una** consulta \`SELECT ... FROM usuarios WHERE id IN (?, ?, ...)\` se obtienen el nombre, avatar y nivel **actuales** de los autores (\`usuario\`, \`usuario_avatar\`, \`usuario_nivel_actual\`). \`nivel_usuario\` sigue siendo la foto del nivel al calificar.`, parameters: [pid()],
      responses: { 200: resp('Resumen y detalle', { type: 'object', properties: { resumen: { type: 'object' }, ratings: { type: 'array', items: ref('Rating') } } },
        { resumen: { total: 2, promedio_valor: 0, menos_exigente: 1, igual: 0, mas_exigente: 1 }, ratings: [{ id: '65a105000000000000000001', id_usuario: '65a101000000000000000001', usuario: 'Camila Rojas', usuario_avatar: 'https://ui-avatars.com/api/?name=Camila+Rojas', usuario_nivel_actual: 5.5, id_partitura: '65a104000000000000000001', valor: 1, nivel_usuario: 5.5 }] }),
        404: e404('PARTITURA_NO_ENCONTRADA', 'No existe una partitura con ese id') } },
    post: { tags: ['Ratings'], summary: 'Calificar la dificultad (CU02)', description: '**BD:** MongoDB (el nivel del usuario se lee de TiDB al validar la sesión). Registra cuán exigente le resultó la partitura **respecto del nivel actual del usuario**: `-1` menos exigente, `0` igual, `1` más exigente. El nivel del usuario se guarda en el rating como foto histórica. Si ya había calificado, el rating se reemplaza. La dificultad calculada se recalcula con un promedio bayesiano ponderado por nivel. (INSERT de la Etapa 1)',
      parameters: [pid(), demo],
      requestBody: body({ type: 'object', required: ['valor'], properties: { valor: { type: 'integer', enum: [-1, 0, 1] } } }, { valor: 1 }),
      responses: { 201: resp('Rating creado', { type: 'object', properties: { partitura: ref('Partitura'), rating: ref('Rating'), dificultadPrevia: { type: 'number' }, dificultadNueva: { type: 'number' } } }), 200: resp('Rating reemplazado', null), 400: e400, 404: e404('PARTITURA_NO_ENCONTRADA', 'No existe una partitura con ese id') } },
  },
  '/ratings': { get: { tags: ['Ratings'], summary: 'Últimas calificaciones (moderación)',
    description: `${BD.ambas}. Solo rol **moderador**. Ratings más recientes de MongoDB, con el nombre y nivel actuales de su autor desde TiDB (una sola consulta \`WHERE id IN (...)\`).`,
    parameters: [{ name: 'limite', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 } }, demo],
    responses: { 200: resp('Calificaciones', { type: 'array', items: ref('Rating') }), 400: e400, 403: e403 } } },
  '/ratings/{id}': { delete: { tags: ['Ratings'], summary: 'Eliminar un rating (moderación)', description: '**BD:** MongoDB. Solo rol **moderador**. Recalcula la dificultad de la partitura.',
    parameters: [pid('id', 'Id del rating'), demo], responses: { 200: resp('Rating eliminado', null), 400: errResp('Id inválido', 'ID_INVALIDO'), 403: e403, 404: e404('RATING_NO_ENCONTRADO', 'No existe un rating con ese id') } } },
  '/obras': { get: { tags: ['Catálogos y obras'], summary: 'Listar obras', description: `${BD.ambas}: obras de MongoDB; el nombre de quien la subió (\`subido_por\`) se completa desde TiDB en una sola consulta.`, responses: { 200: resp('Obras', { type: 'array', items: ref('Obra') }, [{ id: '65a102000000000000000001', nombre: 'Clair de lune', autor: 'Claude Debussy', epoca: 'Impresionista' }]) } } },
  '/catalogos': { get: { tags: ['Catálogos y obras'], summary: 'Listar catálogos', description: `${BD.ambas}: catálogos de MongoDB con el nombre actual de su autor desde TiDB.`, responses: { 200: resp('Catálogos', { type: 'array', items: ref('Catalogo') }) } } },
  '/catalogos/{id}': { get: { tags: ['Catálogos y obras'], summary: 'Catálogo con sus partituras completas',
    description: '**BD:** MongoDB + TiDB. Consulta con **JOIN** (`$lookup`) en MongoDB, más el autor del catálogo desde TiDB: trae los documentos completos de las partituras del catálogo (con precio y dificultad), que no se copian dentro del catálogo porque cambian seguido.',
    parameters: [pid('id', 'Id del catálogo')], responses: { 200: resp('Catálogo', ref('Catalogo')), 400: errResp('Id inválido', 'ID_INVALIDO'), 404: e404('CATALOGO_NO_ENCONTRADO', 'No existe un catálogo con ese id') } } },
  '/usuarios': {
    get: { tags: ['Usuarios'], summary: 'Listar usuarios (moderación)',
      description: `${BD.ambas}. Solo rol **moderador**. TiDB: \`SELECT ... FROM usuarios WHERE nombre LIKE ? OR email LIKE ?\` (parametrizado, máx. 200). MongoDB: tres agregaciones (\`$group\`) cuentan para **todos** los usuarios a la vez sus calificaciones, obras subidas y partituras en repertorio.`,
      parameters: [{ name: 'q', in: 'query', required: false, schema: { type: 'string' }, description: 'Texto a buscar en el nombre o el correo' }, demo],
      responses: { 200: resp('Usuarios con su actividad', { type: 'array', items: ref('Usuario') }, [{ ...EJ_USUARIO, estadisticas: { ratings: 4, obras_subidas: 1, repertorio: 3 } }]), 403: e403 } },
    post: { tags: ['Usuarios'], summary: 'Crear un usuario', description: '**BD:** TiDB. INSERT parametrizado en la tabla `usuarios` (y `usuario_instrumentos`). La contraseña se guarda con hash. Un email repetido viola `UNIQUE(email)` y responde **409**.',
    requestBody: body({ type: 'object', required: ['nombre', 'email', 'contrasena'], properties: { nombre: { type: 'string' }, email: { type: 'string' }, contrasena: { type: 'string', minLength: 8 }, nivel_tecnico: { type: 'number', minimum: 1, maximum: 10 }, estilo: { type: 'string' }, instrumento_principal: { type: 'string' }, link_portafolio: { type: 'string' } } },
      { nombre: 'Ana Prueba', email: 'ana@prueba.cl', contrasena: 'clave12345', nivel_tecnico: 3 }),
    responses: { 201: resp('Usuario creado', ref('Usuario'), EJ_USUARIO), 400: e400, 409: e409 } } },
  '/usuarios/me': {
    get: { tags: ['Usuarios'], summary: 'Perfil del usuario actual', description: `${BD.ambas}: datos del usuario desde TiDB y \`estadisticas\` contadas en MongoDB (repertorio, favoritos, ratings y obras subidas).`, parameters: [demo], responses: { 200: resp('Usuario con estadísticas', ref('Usuario'), EJ_PERFIL), 401: e401 } },
    put: { tags: ['Usuarios'], summary: 'Editar el perfil', description: '**BD:** TiDB. UPDATE parametrizado dentro de una transacción (la lista de instrumentos se reemplaza en `usuario_instrumentos`). Solo se actualizan columnas de una lista blanca.', parameters: [demo],
      requestBody: body({ type: 'object', properties: { nombre: { type: 'string' }, email: { type: 'string' }, instrumento_principal: { type: 'string' }, link_portafolio: { type: 'string' }, bio: { type: 'string' }, instrumentos_secundarios: { type: 'array', items: { type: 'string' } } } }, { nombre: 'Camila Rojas', instrumento_principal: 'Piano' }),
      responses: { 200: resp('Usuario actualizado', ref('Usuario')), 400: e400, 409: errResp('El correo ya está en uso', 'EMAIL_REGISTRADO') } },
  },
  '/usuarios/me/repertorio': {
    get: { tags: ['Repertorio y favoritos'], summary: 'Mi repertorio', description: '**BD:** MongoDB. Consulta con **JOIN** (`$lookup`) entre `biblioteca` y `partituras`.', parameters: [demo], responses: { 200: resp('Partituras del repertorio', { type: 'array', items: ref('ItemRepertorio') }) } },
    post: { tags: ['Repertorio y favoritos'], summary: 'Añadir al repertorio (CU01)', description: '**BD:** MongoDB + TiDB. Guarda la partitura en `biblioteca` (MongoDB) y **recalcula el nivel técnico** del usuario, que se actualiza en la tabla `usuarios` (TiDB).', parameters: [demo],
      requestBody: body({ type: 'object', required: ['partituraId'], properties: { partituraId: { type: 'string' } } }, { partituraId: '65a104000000000000000007' }),
      responses: { 201: resp('Añadida', { type: 'object', properties: { item: ref('ItemRepertorio'), usuario: ref('Usuario'), nivelAnterior: { type: 'number' }, nuevoNivel: { type: 'number' }, delta: { type: 'number' } } }), 400: e400, 404: e404('PARTITURA_NO_ENCONTRADA', 'No existe una partitura con ese id'), 409: errResp('Ya está en el repertorio', 'YA_EN_REPERTORIO') } },
  },
  '/usuarios/me/repertorio/{partituraId}': { delete: { tags: ['Repertorio y favoritos'], summary: 'Quitar del repertorio', description: '**BD:** MongoDB + TiDB. Quita la partitura de `biblioteca` y recalcula el nivel técnico en `usuarios`.', parameters: [pid('partituraId'), demo],
    responses: { 200: resp('Quitada', null), 400: errResp('Id inválido', 'ID_INVALIDO'), 404: e404('NO_ESTA_EN_REPERTORIO', 'La partitura no está en tu repertorio') } } },
  '/usuarios/me/favoritos': {
    get: { tags: ['Repertorio y favoritos'], summary: 'Mis favoritos', description: BD.mongo, parameters: [demo], responses: { 200: resp('Partituras guardadas', { type: 'array', items: ref('Partitura') }) } },
    post: { tags: ['Repertorio y favoritos'], summary: 'Guardar en favoritos', description: BD.mongo, parameters: [demo],
      requestBody: body({ type: 'object', required: ['partituraId'], properties: { partituraId: { type: 'string' } } }, { partituraId: '65a104000000000000000002' }),
      responses: { 201: resp('Guardada', ref('Partitura')), 400: e400, 404: e404('PARTITURA_NO_ENCONTRADA', 'No existe una partitura con ese id'), 409: errResp('Ya está en favoritos', 'YA_EN_FAVORITOS') } },
  },
  '/usuarios/me/favoritos/{partituraId}': { delete: { tags: ['Repertorio y favoritos'], summary: 'Quitar de favoritos', description: BD.mongo, parameters: [pid('partituraId'), demo],
    responses: { 200: resp('Quitada', null), 400: errResp('Id inválido', 'ID_INVALIDO'), 404: e404('NO_ESTA_EN_FAVORITOS', 'La partitura no está en tus favoritos') } } },
  '/usuarios/{id}/nivel': { put: { tags: ['Usuarios'], summary: 'Actualizar el nivel técnico de un usuario', description: '**BD:** TiDB. UPDATE parametrizado (solo moderador). Los ratings ya emitidos no cambian (guardan una foto del nivel).', parameters: [pid('id', 'Id del usuario'), demo],
    requestBody: body({ type: 'object', required: ['nivel_tecnico'], properties: { nivel_tecnico: { type: 'number', minimum: 1, maximum: 10 } } }, { nivel_tecnico: 6.5 }),
    responses: { 200: resp('Usuario actualizado', ref('Usuario')), 400: e400, 404: e404('USUARIO_NO_ENCONTRADO', 'No existe un usuario con ese id') } } },
  '/usuarios/{id}': { delete: { tags: ['Usuarios'], summary: 'Eliminar un usuario (moderador)', description: '**BD:** MongoDB + TiDB. Borrado **en cascada entre bases**: primero elimina en MongoDB sus obras, catálogos, las partituras de esas obras, sus ratings y su biblioteca (y recalcula la dificultad de las partituras que había calificado); borra del bucket los PDF de esas partituras; y al final borra la fila en TiDB, y la FK `ON DELETE CASCADE` elimina sus instrumentos. No permite eliminar al usuario demo.',
    parameters: [pid('id', 'Id del usuario'), demo], responses: { 200: resp('Eliminado', null), 403: e403, 404: e404('USUARIO_NO_ENCONTRADO', 'No existe un usuario con ese id'), 409: errResp('No se puede eliminar el usuario demo ni la propia cuenta', 'NO_AUTOELIMINAR') } } },
  '/admin/estructura': { post: { tags: ['Administración'], summary: 'Equivalentes de ALTER y DROP (moderador)', description: '**BD:** TiDB (`alter1`) y MongoDB (`alter2`, `drop`). Solo rol moderador y con `ENABLE_ADMIN=true`.\n\n* `alter1` — responde **409 DDL_NO_PERMITIDO**: la tabla `usuarios` está en TiDB y la API se conecta con un usuario sin permiso de ALTER (mínimo privilegio). Su equivalente, `created_at`, ya está en `db/schema.sql`.\n* `alter2` — ALTER TABLE MODIFY: convierte `precio` a Decimal128.\n* `drop` — DROP TABLE: elimina la colección `ratings` (se restaura con `npm run seed`).', parameters: [demo],
    requestBody: body({ type: 'object', required: ['tipo'], properties: { tipo: { type: 'string', enum: ['alter1', 'alter2', 'drop'] } } }, { tipo: 'alter1' }),
    responses: { 200: resp('Operación ejecutada', null), 400: e400, 403: e403, 409: errResp('ALTER no permitido sobre TiDB para el usuario de la app', 'DDL_NO_PERMITIDO') } } },
  '/health': { get: { tags: ['Sistema'], summary: 'Estado de la API y de ambas bases',
    description: 'Ejecuta `ping` en MongoDB y `SELECT 1` en TiDB y mide cuánto tarda cada una; también lista un objeto del bucket para informar su estado. Responde **200** si ambas bases responden y **503** si alguna falla (el bucket es informativo: sin él la app funciona, pero no se pueden subir ni descargar PDF).',
    responses: { 200: resp('Ambas bases responden', ref('Salud'), { estado: 'ok', bases: { mongodb: { ok: true, ms: 12 }, tidb: { ok: true, ms: 18 } }, almacenamiento: { proveedor: 'Backblaze B2 (API S3)', ok: true, ms: 95 }, fecha: '2026-11-28T19:00:00.000Z' }),
      503: resp('Alguna base no responde', ref('Salud'), { estado: 'degradado', bases: { mongodb: { ok: true, ms: 11 }, tidb: { ok: false, ms: 5003 } }, fecha: '2026-11-28T19:00:00.000Z' }) } } },
};

// Autenticación
const credenciales = { email: { type: 'string', format: 'email' }, password: { type: 'string', minLength: 8 } };
const respAuth = { type: 'object', properties: { usuario: ref('Usuario') } };
const cabeceraCookie = { 'Set-Cookie': { description: 'Cookie de sesión con el JWT: `token=...; HttpOnly; Path=/; Max-Age=86400` (en producción además `Secure; SameSite=None; Partitioned`)', schema: { type: 'string' } } };
const conCookie = (r) => ({ ...r, headers: cabeceraCookie });
Object.assign(paths, {
  '/auth/register': { post: { tags: ['Autenticación'], summary: 'Crear una cuenta', description: '**BD:** TiDB. INSERT parametrizado en `usuarios` con la contraseña en hash bcrypt. Inicia la sesión: el JWT llega en la cookie `HttpOnly` (cabecera `Set-Cookie`), no en el cuerpo.',
    requestBody: body({ type: 'object', required: ['nombre', 'email', 'password'], properties: { nombre: { type: 'string' }, ...credenciales } }, { nombre: 'Ana Prueba', email: 'ana@prueba.cl', password: 'clave12345' }),
    responses: { 201: conCookie(resp('Cuenta creada', respAuth, { usuario: EJ_USUARIO })), 400: e400, 409: errResp('El correo ya está registrado', 'EMAIL_REGISTRADO') } } },
  '/auth/login': { post: { tags: ['Autenticación'], summary: 'Iniciar sesión', description: '**BD:** TiDB. Busca el usuario con `SELECT ... WHERE email = ?` (índice único) y compara el hash. Si es correcto, responde con la cookie de sesión `HttpOnly`. Un intento de inyección como `x\' OR \'1\'=\'1` responde **401**, porque el valor nunca se interpreta como SQL.',
    requestBody: body({ type: 'object', required: ['email', 'password'], properties: credenciales }, { email: 'camila.rojas@example.com', password: 'partituras123' }),
    responses: { 200: conCookie(resp('Sesión iniciada', respAuth, { usuario: EJ_USUARIO })), 400: e400, 401: errResp('Correo o contraseña incorrectos', 'CREDENCIALES_INVALIDAS') } } },
  '/auth/logout': { post: { tags: ['Autenticación'], summary: 'Cerrar sesión', description: 'Elimina la cookie de sesión (`Set-Cookie` con fecha vencida). No usa base de datos.',
    responses: { 200: resp('Sesión cerrada', { type: 'object', properties: { mensaje: { type: 'string' } } }) } } },
  '/auth/perfil': { get: { tags: ['Autenticación'], summary: 'Usuario de la sesión', description: `${BD.ambas}: el usuario se lee de TiDB y sus estadísticas de MongoDB. La app lo llama al cargar para saber si hay sesión (sin cookie responde 401).`, parameters: [demo],
    responses: { 200: resp('Usuario con estadísticas', ref('Usuario'), EJ_PERFIL), 403: errResp('Cookie de sesión inválida', 'TOKEN_INVALIDO') } } },
});

// Reemplaza el marcador por el esquema de seguridad de la cookie de sesión
for (const ops of Object.values(paths)) {
  for (const op of Object.values(ops)) {
    if (!op.parameters || !op.parameters.some((p) => p.__requiereToken)) continue;
    op.parameters = op.parameters.filter((p) => !p.__requiereToken);
    if (!op.parameters.length) delete op.parameters;
    op.security = [{ cookieAuth: [] }];
    op.responses = { 401: e401, ...op.responses };
  }
}

const schemas = {
  Error: { type: 'object', properties: { error: { type: 'object', properties: { codigo: { type: 'string' }, mensaje: { type: 'string' } } } } },
  Partitura: { type: 'object', example: EJ_PARTITURA, properties: {
    id: { type: 'string' }, id_obra: { type: 'string' }, nombre: { type: 'string' }, obra_nombre: { type: 'string' }, autor_obra: { type: 'string' },
    instrumentacion: { type: 'string' }, estilo: { type: 'string' }, arreglo: { type: 'string', nullable: true }, arreglista: { type: 'string', nullable: true },
    transcriptor: { type: 'string', nullable: true }, editor: { type: 'string', nullable: true }, url: { type: 'string', nullable: true },
    archivo: { type: 'object', nullable: true, description: 'PDF en el bucket (null si no tiene)', properties: { nombre: { type: 'string' }, tamano_bytes: { type: 'integer' }, subido_en: { type: 'string', format: 'date-time' } } }, info: { type: 'string' }, precio: { type: 'integer' },
    dificultadEstimada: { type: 'number' }, dificultadCalculada: { type: 'number' }, totalRatings: { type: 'integer' },
    dificultadSumas: { type: 'object', properties: { suma_ponderada: { type: 'number' }, suma_pesos: { type: 'number' } } }, creada_en: { type: 'string', format: 'date-time', nullable: true } } },
  ItemRepertorio: { allOf: [ref('Partitura'), { type: 'object', properties: { fecha_agregado: { type: 'string', example: '2026-11-02' }, estado_dominio: { type: 'string', example: 'Dominada' }, calificado: { type: 'boolean' }, mi_calificacion: { type: 'integer', nullable: true, enum: [-1, 0, 1] } } }] },
  Usuario: { type: 'object', example: EJ_USUARIO, properties: { id: { type: 'string' }, nombre: { type: 'string' }, email: { type: 'string' }, rol: { type: 'string', enum: ['usuario', 'moderador'] }, estilo: { type: 'string', nullable: true }, nivel_tecnico: { type: 'number' }, nivel_base: { type: 'number' }, instrumento_principal: { type: 'string' }, instrumentos_secundarios: { type: 'array', items: { type: 'string' } }, link_portafolio: { type: 'string', nullable: true }, avatar_url: { type: 'string', nullable: true }, bio: { type: 'string' },
    estadisticas: { type: 'object', description: 'Solo en /usuarios/me y /auth/perfil. Conteos calculados en MongoDB.', properties: { repertorio: { type: 'integer' }, favoritos: { type: 'integer' }, ratings: { type: 'integer' }, obras_subidas: { type: 'integer' } } } } },
  Obra: { type: 'object', properties: { id: { type: 'string' }, nombre: { type: 'string' }, autor: { type: 'string' }, epoca: { type: 'string', nullable: true }, info: { type: 'string', nullable: true }, anno: { type: 'integer', nullable: true }, version: { type: 'string', nullable: true }, autor_version: { type: 'string', nullable: true } } },
  Catalogo: { type: 'object', properties: { id: { type: 'string' }, nombre: { type: 'string' }, instrumento: { type: 'string' }, estilo: { type: 'string' }, autor: { type: 'string' }, subido_por: { type: 'object', properties: { id: { type: 'string' }, nombre: { type: 'string' } } }, partituras: { type: 'array', items: { type: 'object' } } } },
  Rating: { type: 'object', properties: { id: { type: 'string' }, id_usuario: { type: 'string' }, usuario: { type: 'string', description: 'Nombre actual del autor (TiDB)' }, usuario_avatar: { type: 'string', nullable: true, description: 'Avatar actual del autor (TiDB)' }, usuario_nivel_actual: { type: 'number', nullable: true, description: 'Nivel técnico actual del autor (TiDB)' }, partitura: { type: 'string', nullable: true, description: 'Nombre de la partitura calificada' }, id_partitura: { type: 'string' }, valor: { type: 'integer', enum: [-1, 0, 1] }, nivel_usuario: { type: 'number', description: 'Nivel del usuario cuando calificó (foto histórica, MongoDB)' } } },
  Salud: { type: 'object', properties: { estado: { type: 'string', enum: ['ok', 'degradado'] }, almacenamiento: { type: 'object', properties: { proveedor: { type: 'string' }, ok: { type: 'boolean' }, ms: { type: 'integer' }, configurado: { type: 'boolean' } } }, bases: { type: 'object', properties: { mongodb: { type: 'object', properties: { ok: { type: 'boolean' }, ms: { type: 'integer' } } }, tidb: { type: 'object', properties: { ok: { type: 'boolean' }, ms: { type: 'integer' } } } } }, fecha: { type: 'string', format: 'date-time' } } },
  Facetas: { type: 'object', properties: { instrumentaciones: { type: 'array', items: { type: 'object', properties: { valor: { type: 'string' }, cantidad: { type: 'integer' } } } }, estilos: { type: 'array', items: { type: 'object', properties: { valor: { type: 'string' }, cantidad: { type: 'integer' } } } }, precio: { type: 'object' } } },
};

module.exports = {
  openapi: '3.0.3',
  info: { title: 'API ScorePulse (App Partituras)', version: '3.0.0', description: DESCRIPCION },
  servers: [{ url: '/api', description: 'Servidor actual' }],
  tags: [{ name: 'Autenticación' }, { name: 'Partituras' }, { name: 'Ratings' }, { name: 'Repertorio y favoritos' }, { name: 'Archivos (bucket)' }, { name: 'Catálogos y obras' }, { name: 'Usuarios' }, { name: 'Administración' }, { name: 'Sistema' }],
  paths,
  components: {
    schemas,
    securitySchemes: { cookieAuth: { type: 'apiKey', in: 'cookie', name: 'token', description: 'JWT en cookie HttpOnly. Se obtiene con POST /auth/login o /auth/register; el navegador la envía sola (no hace falta usar Authorize).' } },
  },
};

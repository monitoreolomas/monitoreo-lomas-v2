# Monitoreo Lomas · Manual de usuario

Guía para quienes usan las apps de **carga** y de **reportes** del área de Monitoreo del
Municipio de Lomas de Zamora.

**Índice**

1. [Qué es el sistema](#1-qué-es-el-sistema)
2. [Ingresar y la contraseña](#2-ingresar-y-la-contraseña)
3. [App de carga](#3-app-de-carga)
4. [App de reportes: cómo se usa](#4-app-de-reportes-cómo-se-usa)
5. [Reporte de alertas](#5-reporte-de-alertas)
6. [Vecinos registrados](#6-vecinos-registrados)
7. [Sirenas en vivo](#7-sirenas-en-vivo)
8. [Reporte de Tarima](#8-reporte-de-tarima)
9. [Mi reporte](#9-mi-reporte)
10. [Chat de datos](#10-chat-de-datos)
11. [Cada cuánto se actualizan los datos](#11-cada-cuánto-se-actualizan-los-datos)
12. [Glosario](#12-glosario)
13. [Preguntas frecuentes](#13-preguntas-frecuentes)

---

## 1. Qué es el sistema

Son dos aplicaciones web que trabajan sobre la misma base de datos:

- **App de carga**: para registrar las **alertas** (WhatsApp, Botmarket y Sistema) y las
  **novedades de Tarima** (Centro de Operaciones).
- **App de reportes**: para ver los números, compararlos con períodos anteriores y descargarlos
  en PDF. Incluye el reporte de alertas (con vecinos registrados y sirenas en vivo) y el de Tarima.

Cada persona ve solo lo que corresponde a su función:

| Función | App de carga | App de reportes |
|---|---|---|
| Operador/a de alertas | Carga de alertas | — |
| Encargado/a de alertas | Carga de alertas | Reporte de alertas, vecinos y sirenas |
| Operador/a de Tarima | Carga de Tarima | — |
| Encargado/a de Tarima | Carga de Tarima | Reporte de Tarima |
| Dirección | — | Todos los reportes |

## 2. Ingresar y la contraseña

- Direcciones de las apps (guardalas en favoritos):
  - **App de carga**: https://monitoreo-lomas-carga.monitoreolomasapp.workers.dev
  - **App de reportes**: https://monitoreo-lomas-reportes.monitoreolomasapp.workers.dev
- Se ingresa con **usuario y contraseña** (no con correo). El administrador te da tu usuario y una
  contraseña provisoria.
- **En el primer ingreso** la app te pide elegir una contraseña propia de **al menos 12 caracteres**.
  Sirve una frase fácil de recordar para vos: tres o cuatro palabras con algún número.
- Para **cambiarla después**: botón **Contraseña** arriba a la derecha.
- **¿La olvidaste?** Pedile al administrador una nueva (no hay recuperación por correo).
- **La cuenta es personal**: no la compartas. Cada carga queda registrada con el nombre de quien la hizo.
- Botón **Salir** para cerrar la sesión (sobre todo en PCs compartidas).

## 3. App de carga

Si tenés un solo tipo de carga, entrás directo al formulario; si tenés dos, elegís **Alertas** o
**Novedades de Tarima**.

### 3.1 Cargar una alerta

El formulario tiene cuatro pasos (cada uno se marca en verde al completarse):

1. **Tipo**: Sistema, WhatsApp o Botmarket (por dónde llegó la alerta).
2. **Categoría**: Sirena, Policía, Ambulancia, Bomberos o Violencia de Género.
3. **Zona (CGM)**: una de las 14 zonas.
4. **Fecha y hora** del hecho. Por defecto, el momento actual; el botón **Ahora** la vuelve a poner.
   No se aceptan fechas ni horas futuras.

Al tocar **Revisar y guardar** aparece un **resumen** para confirmar. Después de guardar, el
formulario queda listo para la siguiente, y conserva el tipo elegido (suelen cargarse varias seguidas).

### 3.2 Cargar una novedad de Tarima

1. **Categoría** (Robo, Hurto, Accidente de tránsito, Conflicto, Violencia, Heridos, Persecución,
   Obito, Incendios u Otros).
2. **Subcategoría** según la categoría. Si es **Otros**, se escribe un **detalle** breve
   (sin nombres, DNI ni domicilios).
3. **Comisaría**: la **zona** se completa sola según la comisaría.
4. **¿Se ve por cámara?** Sí o No. Si es Sí, el **número de cámara**.
5. **Fecha y hora** del hecho.

### 3.3 Avisos antes de guardar

El resumen puede mostrar avisos (no impiden guardar, pero conviene revisarlos):

- **"La fecha no es hoy"**: para no cargar por error con la fecha de otro día.
- **"Ya hay una alerta/novedad parecida cargada"**: misma categoría y misma zona (o comisaría),
  con 15 minutos o menos de diferencia. Fijate que no sea la misma, cargada por un compañero.

### 3.4 Lo cargado hoy y en el mes

Debajo del formulario se ve lo cargado **hoy** y en el **mes en curso** por todo el equipo, con
totales por categoría. El botón **CSV** descarga la lista para abrirla en Excel.

### 3.5 Errores de carga

Lo cargado **no se puede modificar ni borrar** desde la app. Si te equivocaste, avisale al
administrador: la **anula** con el motivo (aparece tachada como "Anulada" y no cuenta en los
reportes) y, si corresponde, la volvés a cargar bien.

## 4. App de reportes: cómo se usa

### 4.1 Filtros

Arriba de cada reporte, en una sola fila:

- **Período**: mes en curso (por defecto), mes anterior, últimos 7, 30 o 90 días, este año, todo el
  histórico o personalizado (dos fechas).
- **Comparación automática** contra el período anterior equivalente:

| Período elegido | Se compara con |
|---|---|
| Mes en curso (del 1 a hoy) | El mismo tramo del mes anterior (ej.: 1 al 15 de diciembre contra 1 al 15 de noviembre) |
| Mes anterior | El mes previo completo |
| Últimos 7, 30 o 90 días | Los 7, 30 o 90 días anteriores |
| Este año | El mismo tramo del año anterior |
| Personalizado | Los mismos días, justo antes |
| Todo el histórico | Sin comparación |

- **Tipo, categoría, zona, comisaría** (según el reporte): elegí una o varias opciones; "Todas" es
  sin filtro. **Quitar filtros** vuelve a todo.

Todo el reporte se recalcula con el mismo recorte.

### 4.2 Cómo leer los indicadores y gráficos

- **Variación en semáforo**: el porcentaje contra el período anterior, con flecha.
  - En alertas y novedades: **rojo = subió**, **verde = bajó** (más hechos es peor).
  - En altas de vecinos y vistas por cámara: **verde = subió** (es mejor).
  - Gris = sin cambios. "nuevo" = antes había 0.
- **Pasá el mouse** sobre columnas, celdas, zonas o puntos para ver el detalle.
- **Tabla**: cada gráfico tiene un botón para ver los números exactos en una tabla.
- **Más oscuro, más casos**: en mapas de calor y mapas de zonas.
- En los gráficos por día, las columnas con **fondo gris** son sábados, domingos, feriados y asuetos.

### 4.3 Descargar PDF

Botón **Descargar PDF** (arriba a la derecha). Se abre la ventana de impresión: elegí
**"Guardar como PDF"** como destino. Sale en hoja A4 apaisada, con un encabezado con el período,
los filtros, la fecha y quién lo generó.

## 5. Reporte de alertas

**Objetivo**: saber cuántas alertas hubo, de qué tipo, dónde, cuándo y cómo se comparan con el
período anterior.

**Qué se cuenta**: todas las alertas del período (Sistema, WhatsApp y Botmarket), **menos las anuladas**.

> **Origen de los datos**: hasta el 30/11/2026, las alertas vienen del histórico de Novit (todas
> figuran como tipo Sistema). Desde el 01/12/2026 se cargan a mano en la app de carga. WhatsApp y
> Botmarket existen como tipo recién desde esa fecha.

### 5.1 Indicadores

| Indicador | Qué muestra | Cómo se calcula |
|---|---|---|
| **Alertas en el período** | Total de alertas | Cantidad de alertas no anuladas entre las fechas elegidas. La variación compara con el período anterior. |
| **Promedio diario** | Alertas por día | Total ÷ cantidad de días del período (incluye los días sin alertas). |
| **Zona con más alertas** | La zona (CGM) con más casos | La de mayor cantidad, sin contar "Sin zona"; con su cantidad, su % del total y su variación. |
| **Hora pico** | La franja de una hora con más alertas | Por ejemplo, "19 a 20 h" = las alertas entre las 19:00 y las 19:59. |
| **Turno con más alertas** | Mañana, tarde o noche | Según la definición de turnos (ver abajo), con su % del total. |
| **Día con más alertas** | Día de la semana con más casos | Suma de todos los lunes, todos los martes, etc. del período. |

### 5.2 Secciones

- **Lo que cambió**: las 3 zonas o categorías que **más subieron** y las 3 que **más bajaron**
  contra el período anterior, con la diferencia, el "antes → ahora" y el porcentaje. Solo entran las
  que tuvieron **al menos 5 alertas** en alguno de los dos períodos (para no destacar casos como
  "de 1 a 3 = +200 %").
- **Por tipo**: cómo se reparten Sistema, WhatsApp y Botmarket (barra dividida con el % de cada
  uno), con su variación. Los tres aparecen siempre, aunque estén en 0.
- **Por categoría**: de mayor a menor, con % del total y variación.
- **Alertas por día** (o **por mes** si el período dura más de 3 meses): evolución en el tiempo.
  Pasando el mouse se ve el detalle por categoría de cada día.
- **Día de la semana y hora**: mapa de calor de 7 días × 24 horas; muestra en qué momentos de la
  semana se concentran las alertas. Debajo, el total **por hora del día**.
- **Turnos**: alertas por turno y **promedio por día** en días hábiles contra fines de semana y
  feriados (total del grupo ÷ cantidad de días de ese grupo en el período).
- **Por zona (CGM)** y **Mapa de zonas**: ranking con variación y mapa coloreado. Pasar el mouse por
  una zona del ranking la resalta en el mapa. Las alertas "Sin zona" no aparecen en el mapa.
- **Alertas cada 1.000 vecinos registrados**: en qué zonas se usa más el sistema **en proporción a
  sus usuarios**. Cálculo: alertas de la zona ÷ vecinos activos registrados en esa zona al final del
  período × 1.000. Una zona con muchas alertas puede ser solo una zona con muchos usuarios: esta
  tasa permite compararlas de forma justa.

### 5.3 Turnos

| Días | Mañana | Tarde | Noche |
|---|---|---|---|
| Lunes a viernes | 06 a 14 h | 14 a 22 h | 22 a 06 h |
| Sábados, domingos, feriados y asuetos | 06 a 18 h | — | 18 a 06 h |

Los feriados nacionales y los asuetos cargados por el administrador usan el horario de fin de semana.

## 6. Vecinos registrados

Pestaña **Vecinos registrados** dentro del reporte de alertas.

**Objetivo**: conocer a los usuarios de la app de alertas (cuántos son, dónde están, cómo crecen),
**sin datos personales**: no se guardan nombres, DNI, correos, teléfonos ni domicilios.

**Origen y actualización**: se copian de Novit **una vez por día, a las 06:10**. Arriba se ve la
fecha y hora de la última actualización.

### 6.1 Indicadores

| Indicador | Qué muestra | Cómo se calcula |
|---|---|---|
| **Registrados al [fecha]** | Base de usuarios al final del período | Cuentas activas dadas de alta hasta la fecha final del período. Debajo: cuántos se sumaron en el período y cuántas cuentas están inactivas. |
| **Altas en el período** | Cuentas nuevas | Cuentas creadas entre las fechas elegidas (activas o no), con variación (verde si subió). |
| **Altas por día** | Ritmo de altas | Altas del período ÷ cantidad de días. |
| **Zona con más altas** | Dónde se sumaron más vecinos | Zona con más altas en el período (sin contar "Sin zona"). |
| **Con DNI escaneado** | Cuentas con identidad validada | % de los registrados que escanearon su DNI en la app. |
| **Usan Android** | Plataforma principal | % de los registrados que usan la app desde Android. |

### 6.2 Secciones

- **Altas por día / por mes**: evolución de las altas.
- **Vecinos por zona** y **Mapa de vecinos**: registrados por zona, con las altas del período al costado.
- **Perfil de**: un selector para ver la edad, el sexo, la plataforma y el DNI de **todos los
  registrados** o **solo de las altas del período** (por ejemplo, para saber quiénes se sumaron el
  mes pasado).
- **Edad**: por franjas, **aproximada** a partir del año de nacimiento; al costado, el % de mujeres
  de cada franja.
- **Plataforma, sexo y categoría**: Android, iPhone o web; sexo declarado en la app; y la **categoría**
  que tiene el vecino en Novit: **Normal** o **Violencia de género** (incluye "VG alto riesgo").
  La categoría es la que figura hoy en Novit, sin tener en cuenta fechas de vencimiento.

> **Límite a tener en cuenta**: Novit solo informa si una cuenta está activa **hoy**. Para un período
> viejo, "registrados" son las cuentas que se habían dado de alta para esa fecha **y siguen activas hoy**.

## 7. Sirenas en vivo

Pestaña **Sirenas en vivo** dentro del reporte de alertas.

**Objetivo**: saber qué sirenas comunitarias están funcionando ahora y cuáles hay que revisar.

**Actualización**: el sistema lee el estado de las sirenas en Novit **cada 2 minutos**, y la
pantalla **se actualiza sola** (el punto verde junto al título indica que está conectada).

### 7.1 Indicadores

| Indicador | Qué muestra | Cómo se calcula |
|---|---|---|
| **Sirenas online** | Cuántas funcionan ahora | Sirenas activas conectadas, sobre el total de activas. |
| **Offline ahora** | Cuántas están sin conexión | Sirenas activas desconectadas y su %. |
| **Offline hace más de 24 h** | Las que conviene revisar | Sin conexión desde hace más de un día. |
| **Disponibilidad 7 días** | Qué tan estable es la red | % del tiempo que las sirenas estuvieron online en los últimos 7 días (suma del tiempo online ÷ tiempo total). Se calcula con el historial, que empezó a registrarse el 01/12/2026: hasta juntar 7 días cubre menos tiempo (la tarjeta dice desde cuándo). |
| **Dadas de baja** | Sirenas que ya no figuran en Novit | Se conservan con su historial, pero no se cuentan. |
| **Zona más afectada** | La zona con menor % online | Con su % de sirenas online. |

### 7.2 Secciones

- **Mapa de sirenas**: un punto por sirena; verde = online, rojo = offline (los rojos se dibujan
  arriba para que se vean). Pasando el mouse: zona, estado y desde cuándo.
- **Offline por zona**: cantidad de sirenas offline en cada zona, con el % online de la zona.
- **Sirenas offline**: lista de la que lleva más tiempo sin conexión a la más reciente, con zona,
  dirección, desde cuándo y avisos de falla (error de memoria o de actualización).

## 8. Reporte de Tarima

**Objetivo**: entender qué pasa en el territorio según las novedades del Centro de Operaciones:
cuántos hechos, de qué tipo y gravedad, dónde, cuándo y cuántos se vieron por cámara.

**Qué se cuenta**: todas las novedades del período, **menos las anuladas**. Hasta el 30/11/2026
vienen del histórico de la planilla anterior; desde el 01/12/2026, de la app de carga.

### 8.1 Indicadores

| Indicador | Qué muestra | Cómo se calcula |
|---|---|---|
| **Novedades en el período** | Total de hechos | Cantidad de novedades no anuladas, con variación. |
| **Índice de riesgo** | Gravedad promedio | Promedio del **peso de riesgo** de cada novedad, de 1 (bajo) a 5 (alto). Sube si aumentan los hechos graves, aunque el total no cambie. |
| **Vistas por cámara** | Cobertura de cámaras | Novedades vistas por cámara ÷ novedades **con ese dato** (antes de septiembre de 2025 no se preguntaba; esas quedan como "sin dato"). Verde si subió. |
| **Comisaría con más novedades** | Dónde se concentran los hechos | Con su cantidad, % y variación. |
| **Zona con más novedades** | Ídem, por zona | La zona sale siempre de la comisaría. |
| **Hora pico** | La franja de una hora con más hechos | Con el turno al que pertenece. |

**Peso de riesgo de cada categoría** (lo define el administrador):

| Categoría | Peso |
|---|:-:|
| Heridos | 5 |
| Obito | 5 |
| Violencia | 4 |
| Robo | 3 |
| Persecución | 3 |
| Incendios | 3 |
| Hurto | 2 |
| Accidente de tránsito | 2 |
| Conflicto | 2 |
| Otros | 1 |

Ejemplo: 3 novedades (un Robo, un Hurto y un Otros) dan (3 + 2 + 1) ÷ 3 = índice **2,0**.

### 8.2 Secciones

- **Lo que cambió**: las zonas, categorías y comisarías que más subieron y bajaron (mínimo 5 novedades).
- **Por categoría**: ranking con variación. **Hacé clic en una categoría** para ver a la derecha el
  **detalle de sus subcategorías**, su peso de riesgo y su % visto por cámara.
- **Novedades por día / por mes**, **Día de la semana y hora** y **Turnos**: igual que en alertas.
- **Por comisaría**: ranking con variación.
- **Vistas por cámara, por comisaría**: % de novedades vistas por cámara en cada comisaría (sobre las que tienen el dato).
- **Por zona (CGM)** y **Mapa de zonas**, con el **índice de riesgo por zona** (las 5 de mayor riesgo promedio).
- **Comisaría × categoría**: tabla de calor con las 6 categorías con más novedades; muestra, por
  ejemplo, qué comisaría concentra los robos.

## 9. Mi reporte

**Objetivo**: armar un reporte propio con **solo los indicadores y gráficos que hacen falta** (por
ejemplo, para mandarlo a otra área) y descargarlo en PDF. Lo puede usar cualquiera que vea reportes;
cada uno ve los bloques de los módulos que tiene habilitados.

### 9.1 Armar el reporte

1. En la pantalla de inicio de la app de reportes, elegí **Mi reporte**.
2. Tocá **Elegir indicadores y gráficos**. A la izquierda están todos los disponibles, agrupados por
   tipo: primero todos los **indicadores** y después todos los **gráficos**, cada uno separado por
   módulo (Alertas, Vecinos registrados, Sirenas y Tarima). Tocá los que quieras sumar: quedan
   marcados con un tilde. Tocarlos de nuevo los quita. En vecinos, la plataforma, el sexo y la
   categoría se pueden elegir por separado.
3. A la derecha, en **En tu reporte**, está el orden. Con las flechas (subir / bajar) lo cambiás y con
   la ✕ quitás un bloque. Los indicadores seguidos se muestran en una misma fila.
4. Elegí el **período** arriba de todo, en **Período del reporte** (por defecto, el mes anterior;
   también se puede cambiar desde la vista previa). Todos los bloques se calculan con ese período,
   para **todo el municipio** (sin filtros) y con la misma comparación que los reportes.
5. Tocá **Vista previa** para ver en pantalla cómo va a salir el PDF (una hoja A4 apaisada, con el
   logo, el título y el período). **Volver al armado** te devuelve a la edición.
6. Tocá **Descargar PDF**, igual que en los otros reportes. El PDF lleva el título que elijas, el
   período y quién lo generó.

Los indicadores llevan delante el módulo del que salen (por ejemplo, "Tarima · Hora pico"), para que
no se confundan en el PDF. Las **sirenas** se muestran como estaban **en el momento de generar** el
reporte (no dependen del período).

### 9.2 Plantillas

- **Guardar plantilla**: ponele un nombre (ej.: "Informe mensual para Seguridad") y, si querés, un
  título distinto para el PDF.
- La plantilla guarda **qué bloques y en qué orden, no los números**: cada vez que la abrís se calcula
  con el período que elijas. Así, la misma plantilla sirve todos los meses.
- Al entrar a Mi reporte se abre tu primera plantilla. Con el selector **Plantilla** pasás a otra o
  empezás una **nueva**.
- **Guardar cambios** actualiza la plantilla abierta; **Guardar como nueva** crea una copia (útil para
  armar variantes); **Borrar** la saca de tu lista.
- Las plantillas son **personales**: solo las ves vos, desde cualquier PC.
- Si una plantilla tiene un bloque que ya no existe en la app, se omite y se avisa.

## 10. Chat de datos

> **En preparación**: esta función todavía no está habilitada.

Va a permitir hacer preguntas en palabras comunes sobre el reporte que tengas abierto:

- Responde **solo sobre el módulo abierto** (en Alertas: alertas, vecinos y sirenas; en Tarima: Tarima).
- **Pregunta**: respuestas rápidas con cifras (ej.: "¿Qué comisaría tuvo más robos el mes pasado?").
- **Análisis**: un diagnóstico con puntos críticos, posibles causas y un **plan de acción**
  sugerido. El plan es una **sugerencia para evaluar con el equipo**, no una decisión.
- Debajo de cada respuesta indica **qué consultó y de qué período**, para verificarlo en el reporte.
- No tiene datos de personas: solo totales y agrupaciones.
- Tiene un límite de preguntas por hora y por día.

## 11. Cada cuánto se actualizan los datos

| Dato | Actualización |
|---|---|
| Alertas y novedades de Tarima | **En el momento** en que se cargan (para verlas en un reporte abierto, cambiá un filtro o recargá la página) |
| Sirenas | **Cada 2 minutos**; la pantalla de sirenas se actualiza sola |
| Disponibilidad de sirenas (7 días) | Se recalcula cada 10 minutos mientras la pantalla está abierta |
| Vecinos registrados | **Una vez por día**, a las 06:10 |
| Feriados y asuetos | Los carga el administrador |

## 12. Glosario

| Término | Significado |
|---|---|
| **CGM / Zona** | Centro de Gestión Municipal: las 14 zonas de Lomas de Zamora |
| **Sin zona** | Alertas o vecinos sin dato de zona |
| **Tipo de alerta** | Por dónde llegó: Sistema (app de alertas de Novit), WhatsApp o Botmarket |
| **Novedad** | Hecho registrado por el Centro de Operaciones (Tarima) |
| **Anulada** | Carga corregida por el administrador: queda registrada, pero no se cuenta |
| **Período de comparación** | El período anterior equivalente contra el que se calcula la variación |
| **Variación** | Cambio porcentual: (actual − anterior) ÷ anterior |
| **Índice de riesgo** | Peso promedio de las novedades de Tarima (1 a 5) |
| **Online / offline** | Sirena conectada / sin conexión |
| **Disponibilidad** | % del tiempo que las sirenas estuvieron online |
| **Vecino registrado** | Cuenta activa de la app de alertas |
| **Alta** | Cuenta nueva de la app de alertas |
| **Turno** | Franja horaria (mañana, tarde, noche) según el día |
| **Plantilla** | Armado guardado de Mi reporte: qué indicadores y gráficos, y en qué orden |

## 13. Preguntas frecuentes

**Cargué una alerta y no la veo en el reporte.**
El reporte se calcula cuando se abre o cuando cambiás un filtro. Recargá la página (F5). Verificá
además que la fecha del hecho esté dentro del período elegido.

**¿Por qué WhatsApp y Botmarket aparecen en 0 en períodos viejos?**
Antes del 01/12/2026 todas las alertas venían de Novit como tipo Sistema. Esos tipos empiezan a
tener datos desde la carga manual.

**¿Por qué el mes en curso se compara solo contra unos días del mes anterior?**
Para que la comparación sea justa: si hoy es 15, se compara del 1 al 15 contra del 1 al 15 del mes pasado.

**El porcentaje subió muchísimo, ¿es grave?**
Mirá también la cantidad: pasar de 2 a 4 es +100 %, pero son solo 2 casos más. Por eso "Lo que
cambió" solo muestra casos con al menos 5.

**¿Puedo ver quién cargó cada alerta o datos de un vecino?**
Los reportes muestran totales y agrupaciones. Los datos personales de vecinos no se guardan en el sistema.

**Me equivoqué al cargar.**
No se puede editar desde la app: avisale al administrador para que la anule y volvé a cargarla bien.

**Borré una plantilla de Mi reporte por error.**
Avisale al administrador: puede recuperarla.

**El PDF sale cortado o con colores raros.**
En la ventana de impresión elegí "Guardar como PDF", orientación horizontal, y activá "Gráficos de
fondo" si aparece la opción.

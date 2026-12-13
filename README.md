# Planificador de Tareas

## Descripción del Proyecto
El Planificador de Tareas es una aplicación web para organizar tareas personales por día y por semana. Las tareas se guardan en un backend propio (Spring Boot desplegado en Render) y la interfaz ofrece un tablero por columnas, una vista de lista, un mini calendario, filtros con conteos, categorías, *checklist* por tarea y modo claro u oscuro.

## Enlaces del Proyecto
* **Tablero de Trello:** [[Enlace a tu tablero de Trello](https://trello.com/invite/b/6ae255d98f8406ccf4ec51af/ATTId769f94cb91e7750b2e23f53602250bb0CF5AC6C/desarrollo-administrador-tarea)]
* **Wireframe (Figma):** [[Enlace al diseño en Figma](https://www.figma.com/design/QNs1hNQlQlNA3Rvtl67REo/Administrador-de-Tareas?t=kLf7i1CEuXhIr5SY-1)]
* **Demo del Proyecto (GitHub Pages):** [[Enlace publicado en GitHub Pages](https://jeph204.github.io/AdministradorTareas_Juan/)]
* **Backend (repositorio):** [JEPH204/BackAdministradorTareas](https://github.com/JEPH204/BackAdministradorTareas)

## Funcionalidades
* **CRUD completo contra la API:** crear (`POST`), listar (`GET`), editar y completar (`PUT`) y eliminar (`DELETE`) tareas. Mientras carga se muestra "Cargando tareas..." y el botón de crear queda bloqueado.
* **Filtros con conteos:** Hoy, Esta semana, Todas y Completadas, cada uno con su número de tareas.
* **Mini calendario:** muestra con un punto los días con tareas; al pulsar un día se ven sus tareas.
* **Tablero o Lista:** columnas con tarjetas o filas compactas; la elección se recuerda al recargar.
* **Categorías:** Estudio, Trabajo y Personal, con colores propios.
* **Fechas de un día o en rango:** fechas legibles ("Hoy", "Mañana", "10 – 16 dic") y aviso de tareas atrasadas.
* **Modal de detalle:** editar título, estado, fechas, categoría y descripción, con *checklist* opcional y su progreso.
* **Validaciones:** no se permiten campos vacíos, fechas pasadas al crear, rangos invertidos ni tareas duplicadas con el mismo nombre en fechas que se cruzan (tampoco al editar).
* **Progreso semanal** en la barra lateral y avisos con SweetAlert2.
* **Modo claro y oscuro** que se recuerda al recargar.
* **Diseño adaptable:** escritorio, tablet (columnas que se deslizan) y celular (columnas apiladas).

## Tecnologías
* HTML5, CSS3 y JavaScript (ES6, `fetch` con `async/await`).
* Bootstrap 5.3 y Bootstrap Icons.
* SweetAlert2 para alertas y avisos.
* Google Fonts: Unbounded (títulos) y Manrope (texto).

## Estructura
* `index.html`: estructura de la página, barra lateral y los modales "Nueva tarea" y "Detalle".
* `css/styles.css`: colores de los dos temas en variables CSS y estilos de cada sección.
* `js/taskManager.js`: clase `TaskManager` con la comunicación con la API, los cálculos de fechas y filtros y el HTML de tarjetas y filas.
* `js/app.js`: estado de la pantalla, funciones que pintan la interfaz, validaciones y eventos.

## Cómo usarlo
Abre `index.html` en el navegador o entra a la demo de GitHub Pages. La primera carga puede tardar cerca de un minuto porque el plan gratuito de Render apaga el servidor cuando no se usa.

## Historial de Sprints
* **Sprint 1:** interfaz con Bootstrap, modo oscuro, validación del formulario con `validFormFieldInput(data)` y tarjetas con rangos de fechas.
* **Sprint 2:** clase `TaskManager`, completar y eliminar tareas, vista de tareas de hoy y persistencia en `localStorage`.
* **Sprint 3:** edición desde el modal de detalle y *checklist* opcional por tarea.
* **Sprint 4:** conexión con el backend en Render; `localStorage` dejó de guardar las tareas y solo recuerda el tema y el modo de vista.
* **Rediseño:** barra lateral con filtros, calendario y progreso, vistas Tablero y Lista, categorías, modo claro completo, nueva tipografía y diseño adaptable.

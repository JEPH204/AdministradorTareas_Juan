// URL base de la API del backend (Spring Boot desplegado en Render)
const API_URL = "https://backadministradortareas.onrender.com/api/tasks";

// Etiquetas de categoria que puede tener una tarea (las define el front).
// Si una tarea no trae etiqueta o trae una desconocida, se usa la por defecto.
const TASK_TAGS = ["Estudio", "Trabajo", "Personal"];
const DEFAULT_TASK_TAG = "Personal";

// Nombres cortos para mostrar las fechas legibles en las tarjetas ("Mie 9 dic")
const SHORT_DAY_NAMES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const SHORT_MONTH_NAMES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

class TaskManager {
  // Inicializa el arreglo de tareas y el registro de tareas con peticiones pendientes
  constructor() {
    this.tasks = [];
    this.pendingTaskIds = new Set();
  }

  // Indica si una tarea tiene una peticion al servidor en curso
  isTaskPending(taskId) {
    return this.pendingTaskIds.has(taskId);
  }

  // Hace la peticion fetch; lanza un Error (con .status) si la respuesta no es 2xx
  async request(url, options = {}) {
    const config = { ...options };
    if (config.body !== undefined) {
      config.headers = { "Content-Type": "application/json" };
      config.body = JSON.stringify(config.body);
    }

    const response = await fetch(url, config);
    if (!response.ok) {
      const error = new Error(`Error ${response.status} en ${config.method || "GET"} ${url}`);
      error.status = response.status;
      throw error;
    }

    // 204 No Content (DELETE) no trae body
    if (response.status === 204) return null;
    return response.json();
  }

  // Convierte una tarea del backend al formato del front:
  // dueDate del backend es la fecha final real -> endDate; dueDate pasa a ser la etiqueta visual
  fromApi(apiTask) {
    const startDate = apiTask.startDate || "";
    const endDate = apiTask.dueDate || startDate;
    const checklist = Array.isArray(apiTask.checklist) ? apiTask.checklist : [];

    return {
      id: apiTask.id,
      name: apiTask.name || "",
      description: apiTask.description ?? "",
      startDate: startDate,
      endDate: endDate,
      dueDate: this.buildDueDateLabel(startDate, endDate),
      status: apiTask.status || "PORHACER",
      tag: TASK_TAGS.includes(apiTask.tag) ? apiTask.tag : DEFAULT_TASK_TAG,
      hasChecklist:
        typeof apiTask.hasChecklist === "boolean" ? apiTask.hasChecklist : checklist.length > 0,
      checklist: checklist.map((item) => ({
        id: item.id,
        text: item.text,
        completed: Boolean(item.completed)
      }))
    };
  }

  // Convierte una tarea del front al JSON del backend (sin id, sin endDate ni etiqueta)
  toApi(task) {
    return {
      name: task.name,
      description: task.description,
      startDate: task.startDate,
      dueDate: task.endDate,
      status: task.status,
      tag: task.tag,
      hasChecklist: Boolean(task.hasChecklist),
      checklist: (Array.isArray(task.checklist) ? task.checklist : []).map((item) => ({
        id: item.id,
        text: item.text,
        completed: Boolean(item.completed)
      }))
    };
  }

  // Aplica un cambio sobre una COPIA de la tarea, la envia con PUT y solo si el servidor
  // responde bien reemplaza la tarea local. Devuelve false si no hubo cambio o si la tarea
  // ya tiene una peticion pendiente (evita que un PUT pise a otro).
  async updateTaskOnServer(taskId, applyChange) {
    const currentTask = this.getTaskById(taskId);
    if (!currentTask || this.isTaskPending(taskId)) return false;

    const draft = structuredClone(currentTask);
    if (applyChange(draft) === false) return false;

    this.pendingTaskIds.add(taskId);
    try {
      const savedTask = await this.request(`${API_URL}/${taskId}`, {
        method: "PUT",
        body: this.toApi(draft)
      });
      const index = this.tasks.findIndex((task) => task.id === taskId);
      if (index !== -1) {
        this.tasks[index] = this.fromApi(savedTask);
      }
      return true;
    } finally {
      this.pendingTaskIds.delete(taskId);
    }
  }

  // Busca y devuelve la tarea en this.tasks que coincida con taskId
  getTaskById(taskId) {
    let foundTask;
    for (let task of this.tasks) {
      if (task.id === taskId) {
        foundTask = task;
      }
    }
    return foundTask;
  }

  // Devuelve el numero correlativo visible de la tarea segun su posicion actual
  getTaskDisplayNumber(taskId) {
    const index = this.tasks.findIndex((task) => task.id === taskId);
    return index !== -1 ? index + 1 : taskId;
  }

  // Convierte una fecha "YYYY-MM-DD" a formato corto "DD/MM"
  formatShortDate(dateStr) {
    if (!dateStr || typeof dateStr !== "string") return "";
    const parts = dateStr.split("-");
    if (parts.length !== 3) return dateStr;
    const day = parts[2];
    const month = parts[1];
    return `${day}/${month}`;
  }

  // Construye la etiqueta visible en formato "DD/MM" o "DD/MM - DD/MM"
  buildDueDateLabel(startDate, endDate) {
    const startShort = this.formatShortDate(startDate);
    const endShort = this.formatShortDate(endDate);

    if (!startShort) return endShort;
    if (!endShort || startDate === endDate) return startShort;
    return `${startShort} - ${endShort}`;
  }

  // Crea la tarea en el backend con POST y la agrega usando el id que devuelve el servidor.
  // La etiqueta es opcional: si no llega o no es valida se usa "Personal".
  async addTask(name, description, startDate, endDate = "", tag = DEFAULT_TASK_TAG) {
    const effectiveEnd = endDate || startDate;
    const safeTag = TASK_TAGS.includes(tag) ? tag : DEFAULT_TASK_TAG;

    const createdTask = await this.request(API_URL, {
      method: "POST",
      body: {
        name: name.trim(),
        description: description.trim(),
        startDate: startDate,
        dueDate: effectiveEnd,
        status: "PORHACER",
        tag: safeTag,
        hasChecklist: false,
        checklist: []
      }
    });

    const task = this.fromApi(createdTask);
    this.tasks.push(task);
    return task;
  }

  // Actualiza titulo, descripcion y estado de una tarea existente (PUT).
  // Desde el modal de detalle tambien llegan las fechas y la categoria;
  // si alguno de esos datos no llega, la tarea conserva el que ya tenia
  updateTaskDetails(taskId, { name, description, status, startDate, endDate, tag }) {
    return this.updateTaskOnServer(taskId, (task) => {
      task.name = name.trim();
      task.description = description.trim();
      if (status === "PORHACER" || status === "COMPLETADA") {
        task.status = status;
      }
      if (startDate) {
        task.startDate = startDate;
        task.endDate = endDate || startDate;
      }
      if (TASK_TAGS.includes(tag)) {
        task.tag = tag;
      }
    });
  }

  // Activa o desactiva el checklist opcional de una tarea (PUT)
  setTaskChecklistEnabled(taskId, enabled) {
    return this.updateTaskOnServer(taskId, (task) => {
      task.hasChecklist = Boolean(enabled);
      if (!task.hasChecklist) {
        task.checklist = [];
      }
    });
  }

  // Agrega un elemento al checklist de una tarea y marca que tiene checklist activo (PUT)
  addChecklistItem(taskId, text) {
    const cleanText = (text || "").trim();
    if (!cleanText) return Promise.resolve(false);

    return this.updateTaskOnServer(taskId, (task) => {
      task.hasChecklist = true;
      task.checklist.push({
        id: Date.now() + Math.floor(Math.random() * 1000),
        text: cleanText,
        completed: false
      });
    });
  }

  // Alterna el estado completado de un elemento del checklist (PUT)
  toggleChecklistItem(taskId, itemId) {
    return this.updateTaskOnServer(taskId, (task) => {
      const item = task.checklist.find((entry) => entry.id === itemId);
      if (!item) return false;
      item.completed = !item.completed;
    });
  }

  // Elimina un elemento del checklist de una tarea (PUT)
  deleteChecklistItem(taskId, itemId) {
    return this.updateTaskOnServer(taskId, (task) => {
      task.checklist = task.checklist.filter((entry) => entry.id !== itemId);
    });
  }

  // Alterna el estado de la tarea entre PORHACER y COMPLETADA (PUT)
  toggleTaskStatus(taskId) {
    return this.updateTaskOnServer(taskId, (task) => {
      task.status = task.status !== "COMPLETADA" ? "COMPLETADA" : "PORHACER";
    });
  }

  // Elimina la tarea en el backend (DELETE) y luego la quita del arreglo local.
  // Si el servidor responde 404 la tarea ya no existe, asi que tambien se quita de la pantalla.
  async deleteTask(taskId) {
    if (this.isTaskPending(taskId)) return false;

    this.pendingTaskIds.add(taskId);
    try {
      await this.request(`${API_URL}/${taskId}`, { method: "DELETE" });
    } catch (error) {
      if (error.status !== 404) throw error;
    } finally {
      this.pendingTaskIds.delete(taskId);
    }

    const newTasks = [];
    for (let task of this.tasks) {
      if (task.id !== taskId) {
        newTasks.push(task);
      }
    }
    this.tasks = newTasks;
    return true;
  }

  // =========================================================
  // FECHAS Y FILTROS (funciones puras: solo calculan, no tocan el DOM)
  // Todas las fechas van como texto "YYYY-MM-DD", asi se comparan
  // directamente como texto ("2026-12-09" < "2026-12-12").
  // =========================================================

  // Convierte "YYYY-MM-DD" a un Date en hora local (sin problemas de zona horaria)
  parseDate(dateStr) {
    const [year, month, day] = dateStr.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  // Convierte un Date a texto "YYYY-MM-DD"
  toDateStr(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  // Suma (o resta, si es negativo) dias a una fecha "YYYY-MM-DD"
  addDays(dateStr, days) {
    const date = this.parseDate(dateStr);
    date.setDate(date.getDate() + days);
    return this.toDateStr(date);
  }

  // Devuelve el lunes y el domingo de la semana en la que cae la fecha
  getWeekRange(dateStr) {
    const date = this.parseDate(dateStr);
    const daysSinceMonday = (date.getDay() + 6) % 7; // lunes = 0 ... domingo = 6
    const start = this.addDays(dateStr, -daysSinceMonday);
    return { start: start, end: this.addDays(start, 6) };
  }

  // Inicio y fin de una tarea (si no tiene fin, termina el mismo dia que empieza)
  getTaskRange(task) {
    const start = task.startDate || "";
    const end = task.endDate || start;
    return { start: start, end: end };
  }

  // Indica si la tarea esta completada
  isCompleted(task) {
    return task.status === "COMPLETADA";
  }

  // La tarea esta activa en un dia si ese dia cae entre su inicio y su fin
  isActiveOn(task, dateStr) {
    const range = this.getTaskRange(task);
    return range.start <= dateStr && dateStr <= range.end;
  }

  // La tarea toca un rango de fechas si comparten al menos un dia
  // (misma logica que usaba doDateRangesOverlap en app.js)
  overlapsRange(task, startStr, endStr) {
    const range = this.getTaskRange(task);
    const effectiveEnd = endStr || startStr;
    return range.start <= effectiveEnd && range.end >= startStr;
  }

  // Atrasada: sigue pendiente y su fecha final ya paso
  isOverdue(task, todayStr) {
    return task.status === "PORHACER" && this.getTaskRange(task).end < todayStr;
  }

  // Pendientes que entran en "Esta semana": las que tocan la semana y tambien
  // las atrasadas de semanas anteriores, para que no se pierdan de vista
  isPendingForWeek(task, todayStr, weekStart, weekEnd) {
    if (this.isCompleted(task)) return false;
    return this.overlapsRange(task, weekStart, weekEnd) || this.isOverdue(task, todayStr);
  }

  // Orden de las pendientes: primero las atrasadas, luego por fecha de inicio y luego por id
  sortPending(tasks, todayStr) {
    return [...tasks].sort((a, b) => {
      const overdueA = this.isOverdue(a, todayStr) ? 0 : 1;
      const overdueB = this.isOverdue(b, todayStr) ? 0 : 1;
      if (overdueA !== overdueB) return overdueA - overdueB;
      if (a.startDate !== b.startDate) return a.startDate < b.startDate ? -1 : 1;
      return a.id - b.id;
    });
  }

  // Orden de las completadas: las de fecha mas reciente primero
  sortCompleted(tasks) {
    return [...tasks].sort((a, b) => {
      const endA = this.getTaskRange(a).end;
      const endB = this.getTaskRange(b).end;
      if (endA !== endB) return endA > endB ? -1 : 1;
      return b.id - a.id;
    });
  }

  // Conteos de la barra lateral: pendientes de hoy, pendientes de la semana,
  // total de tareas y total de completadas
  getCounts(todayStr, weekStart, weekEnd) {
    let hoy = 0;
    let semana = 0;
    let completadas = 0;

    for (const task of this.tasks) {
      if (this.isCompleted(task)) {
        completadas++;
        continue;
      }
      if (this.isActiveOn(task, todayStr)) hoy++;
      if (this.isPendingForWeek(task, todayStr, weekStart, weekEnd)) semana++;
    }

    return { hoy: hoy, semana: semana, todas: this.tasks.length, completadas: completadas };
  }

  // Progreso semanal: de las tareas que tocan la semana, cuantas estan completadas
  getWeekProgress(weekStart, weekEnd) {
    const weekTasks = this.tasks.filter((task) => this.overlapsRange(task, weekStart, weekEnd));
    const done = weekTasks.filter((task) => this.isCompleted(task)).length;
    return { done: done, total: weekTasks.length };
  }

  // =========================================================
  // CALENDARIO (funciones puras para el mini calendario)
  // =========================================================

  // Cuenta cuantas tareas pendientes y completadas estan activas en un dia
  // (sirve para el punto de cada dia y para el aria-label)
  getDayTaskCounts(dateStr) {
    let pending = 0;
    let completed = 0;
    for (const task of this.tasks) {
      if (!this.isActiveOn(task, dateStr)) continue;
      if (this.isCompleted(task)) completed++;
      else pending++;
    }
    return { pending: pending, completed: completed };
  }

  // Fechas que dibuja el calendario para un mes "YYYY-MM".
  // Siempre son 6 semanas (42 dias) empezando en lunes, asi el calendario
  // mide lo mismo en todos los meses y la barra lateral no salta
  getMonthGridDates(monthStr) {
    const gridStart = this.getWeekRange(`${monthStr}-01`).start;
    const dates = [];
    for (let i = 0; i < 42; i++) {
      dates.push(this.addDays(gridStart, i));
    }
    return dates;
  }

  // Mueve un mes "YYYY-MM" hacia adelante (+1) o hacia atras (-1);
  // Date se encarga del cambio de anio (diciembre + 1 = enero del siguiente)
  shiftMonth(monthStr, delta) {
    const [year, month] = monthStr.split("-").map(Number);
    return this.toDateStr(new Date(year, month - 1 + delta, 1)).slice(0, 7);
  }

  // Arma las columnas que se ven segun el filtro elegido.
  // Cada columna: { key, title, dotVar, tasks, addDate, emptyText }
  //  - dotVar: variable CSS del color del punto
  //  - addDate: fecha que llenara "+ Anadir aqui" (null = la columna no tiene ese boton)
  getColumns(view, todayStr, selectedDay = null) {
    const tomorrowStr = this.addDays(todayStr, 1);
    const week = this.getWeekRange(todayStr);
    const pending = this.tasks.filter((task) => !this.isCompleted(task));
    const completed = this.tasks.filter((task) => this.isCompleted(task));

    // Ayudante para no repetir el armado de cada columna
    const column = (key, title, dotVar, tasks, addDate, emptyText) => ({
      key: key,
      title: title,
      dotVar: dotVar,
      tasks: tasks,
      addDate: addDate,
      emptyText: emptyText
    });

    if (view === "hoy") {
      return [
        column("hoy-porhacer", "Por hacer", "--accent",
          this.sortPending(pending.filter((task) => this.isActiveOn(task, todayStr)), todayStr),
          todayStr, "Nada para hoy"),
        column("hoy-completadas", "Completadas", "--success",
          this.sortCompleted(completed.filter((task) => this.isActiveOn(task, todayStr))),
          null, "Nada completado hoy")
      ];
    }

    if (view === "todas") {
      return [
        column("todas-encurso", "En curso", "--accent",
          this.sortPending(pending.filter((task) => task.startDate <= todayStr), todayStr),
          todayStr, "Nada en curso"),
        column("todas-proximas", "Próximas", "--week",
          this.sortPending(pending.filter((task) => task.startDate > todayStr), todayStr),
          tomorrowStr, "Nada próximo"),
        column("todas-completadas", "Completadas", "--success",
          this.sortCompleted(completed), null, "Aún no hay tareas completadas")
      ];
    }

    if (view === "completadas") {
      return [
        column("completadas", "Completadas", "--success",
          this.sortCompleted(completed), null, "Aún no hay tareas completadas")
      ];
    }

    if (view === "dia" && selectedDay) {
      // Si el dia elegido ya paso, "+ Anadir aqui" propone hoy (no se puede crear en el pasado)
      const addDate = selectedDay >= todayStr ? selectedDay : todayStr;
      return [
        column("dia-porhacer", "Por hacer", "--accent",
          this.sortPending(pending.filter((task) => this.isActiveOn(task, selectedDay)), todayStr),
          addDate, "Nada pendiente este día"),
        column("dia-completadas", "Completadas", "--success",
          this.sortCompleted(completed.filter((task) => this.isActiveOn(task, selectedDay))),
          null, "Nada completado este día")
      ];
    }

    // Vista por defecto: "Esta semana"
    const weekPending = pending.filter((task) =>
      this.isPendingForWeek(task, todayStr, week.start, week.end)
    );
    return [
      column("semana-hoy", "Hoy", "--accent",
        this.sortPending(weekPending.filter((task) => this.isActiveOn(task, todayStr)), todayStr),
        todayStr, "Nada para hoy"),
      column("semana-resto", "Resto de la semana", "--week",
        this.sortPending(weekPending.filter((task) => !this.isActiveOn(task, todayStr)), todayStr),
        tomorrowStr, "Nada más esta semana"),
      column("semana-completadas", "Completadas", "--success",
        this.sortCompleted(completed.filter((task) => this.overlapsRange(task, week.start, week.end))),
        null, "Nada completado esta semana")
    ];
  }

  // =========================================================
  // HTML DE LA TARJETA
  // =========================================================

  // Escapa el texto que escribe el usuario antes de meterlo en innerHTML,
  // para que algo como "<b>hola</b>" se vea como texto y no se ejecute como HTML
  escapeHtml(text) {
    return String(text ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Fecha corta de un solo dia: "Hoy", "Manana" o "Mie 9 dic".
  // Si la fecha es de otro anio se le agrega el anio al final ("Lun 4 ene 2027")
  formatFriendlyDay(dateStr, todayStr) {
    if (!dateStr) return "";
    if (dateStr === todayStr) return "Hoy";
    if (dateStr === this.addDays(todayStr, 1)) return "Mañana";

    const date = this.parseDate(dateStr);
    const yearSuffix = dateStr.slice(0, 4) !== todayStr.slice(0, 4) ? ` ${date.getFullYear()}` : "";
    return `${SHORT_DAY_NAMES[date.getDay()]} ${date.getDate()} ${SHORT_MONTH_NAMES[date.getMonth()]}${yearSuffix}`;
  }

  // Fecha legible de la tarea para la tarjeta y la lista:
  //  - un solo dia: "Hoy", "Manana" o "Mie 9 dic"
  //  - rango en el mismo mes: "10 – 16 dic"
  //  - rango entre meses: "28 dic – 3 ene"
  //  - si no es del anio actual se agrega el anio
  formatTaskDate(task, todayStr) {
    const range = this.getTaskRange(task);
    if (!range.start) return task.dueDate || "";
    if (range.start === range.end) return this.formatFriendlyDay(range.start, todayStr);

    const start = this.parseDate(range.start);
    const end = this.parseDate(range.end);
    const startMonth = SHORT_MONTH_NAMES[start.getMonth()];
    const endMonth = SHORT_MONTH_NAMES[end.getMonth()];
    const currentYear = Number(todayStr.slice(0, 4));

    // El rango cruza de un anio a otro: se muestran los dos anios
    if (start.getFullYear() !== end.getFullYear()) {
      return `${start.getDate()} ${startMonth} ${start.getFullYear()} – ${end.getDate()} ${endMonth} ${end.getFullYear()}`;
    }

    const yearSuffix = end.getFullYear() !== currentYear ? ` ${end.getFullYear()}` : "";
    if (start.getMonth() === end.getMonth()) {
      return `${start.getDate()} – ${end.getDate()} ${endMonth}${yearSuffix}`;
    }
    return `${start.getDate()} ${startMonth} – ${end.getDate()} ${endMonth}${yearSuffix}`;
  }

  // Datos que comparten la tarjeta (Tablero) y la fila (Lista), para no calcularlos dos veces
  getTaskViewData(task, todayStr) {
    const isCompleted = this.isCompleted(task);
    const isOverdue = this.isOverdue(task, todayStr);
    const checklist = Array.isArray(task.checklist) ? task.checklist : [];
    const doneItems = checklist.filter((item) => item.completed).length;

    return {
      isCompleted: isCompleted,
      isOverdue: isOverdue,
      tag: TASK_TAGS.includes(task.tag) ? task.tag : DEFAULT_TASK_TAG,
      checkLabel: isCompleted ? "Desmarcar y volver a pendiente" : "Marcar como completada",
      dateText: this.formatTaskDate(task, todayStr),
      // Etiqueta ATRASADA solo si aplica
      overdueTag: isOverdue ? `<span class="tag tag-overdue">Atrasada</span>` : "",
      doneItems: doneItems,
      totalItems: checklist.length,
      percent: checklist.length > 0 ? Math.round((doneItems / checklist.length) * 100) : 0
    };
  }

  // Genera el HTML de la tarjeta de una tarea (vista Tablero).
  // Los botones llevan data-action para que app.js sepa que hacer al hacer clic.
  createTaskHtml(task, todayStr) {
    const data = this.getTaskViewData(task, todayStr);

    // Descripcion solo si tiene texto
    const description = task.description
      ? `<p class="task-desc">${this.escapeHtml(task.description)}</p>`
      : "";

    // Barra del checklist solo si la tarea lo tiene activado
    const checklistHtml = task.hasChecklist
      ? `
        <div class="task-progress">
          <div class="progress" role="progressbar" aria-label="Avance del checklist" aria-valuenow="${data.percent}" aria-valuemin="0" aria-valuemax="100">
            <div class="progress-bar" style="width: ${data.percent}%;"></div>
          </div>
          <span>${data.doneItems}/${data.totalItems}</span>
        </div>`
      : "";

    return `
      <article class="task-card${data.isCompleted ? " is-completed" : ""}" data-task-id="${task.id}">
        <div class="task-card-top">
          <span class="tag tag-${data.tag.toLowerCase()}">${data.tag}</span>
          ${data.overdueTag}
          <button type="button" class="task-check" data-action="toggle" aria-label="${data.checkLabel}" title="${data.checkLabel}">
            <i class="bi bi-check-lg"></i>
          </button>
        </div>
        <button type="button" class="task-title" data-action="open">${this.escapeHtml(task.name)}</button>
        ${description}
        ${checklistHtml}
        <div class="task-footer">
          <span class="task-date${data.isOverdue ? " is-overdue" : ""}"><i class="bi bi-calendar3 me-1"></i> ${data.dateText}</span>
          <button type="button" class="task-details" data-action="open">Detalles &rarr;</button>
        </div>
      </article>
    `;
  }

  // Genera el HTML de una fila compacta de 52 px (vista Lista):
  // circulo de completar, titulo, etiquetas, checklist, fecha y flecha para abrir el detalle
  createTaskRowHtml(task, todayStr) {
    const data = this.getTaskViewData(task, todayStr);
    const safeName = this.escapeHtml(task.name);

    // En la lista el checklist se resume como "2/5" con un icono
    const checklistHtml = task.hasChecklist
      ? `<span class="task-row-checklist" title="Checklist"><i class="bi bi-list-check"></i> ${data.doneItems}/${data.totalItems}</span>`
      : "";

    return `
      <article class="task-row${data.isCompleted ? " is-completed" : ""}" data-task-id="${task.id}">
        <button type="button" class="task-check" data-action="toggle" aria-label="${data.checkLabel}" title="${data.checkLabel}">
          <i class="bi bi-check-lg"></i>
        </button>
        <button type="button" class="task-title" data-action="open">${safeName}</button>
        <div class="task-row-meta">
          <span class="tag tag-${data.tag.toLowerCase()}">${data.tag}</span>
          ${data.overdueTag}
          ${checklistHtml}
          <span class="task-date${data.isOverdue ? " is-overdue" : ""}"><i class="bi bi-calendar3 me-1"></i>${data.dateText}</span>
        </div>
        <button type="button" class="task-row-open" data-action="open" aria-label="Ver detalles de ${safeName}">
          <i class="bi bi-chevron-right"></i>
        </button>
      </article>
    `;
  }

  // Carga las tareas desde el backend (GET), las convierte al formato del front
  // y las ordena por id para que la numeracion "Tarea N" sea estable
  async load() {
    const apiTasks = await this.request(API_URL);
    const list = Array.isArray(apiTasks) ? apiTasks : [];
    this.tasks = list
      .map((apiTask) => this.fromApi(apiTask))
      .sort((a, b) => a.id - b.id);
  }
}
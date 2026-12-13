// URL base de la API del backend (Spring Boot desplegado en Render)
const API_URL = "https://backadministradortareas.onrender.com/api/tasks";

// Categorias que puede tener una tarea; si llega una desconocida se usa Personal
const TASK_TAGS = ["Estudio", "Trabajo", "Personal"];
const DEFAULT_TASK_TAG = "Personal";

// Nombres cortos para las fechas de las tarjetas, por ejemplo Mie 9 dic
const SHORT_DAY_NAMES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const SHORT_MONTH_NAMES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

class TaskManager {
  // Guarda las tareas y los ids de las tareas que esperan respuesta del servidor
  constructor() {
    this.tasks = [];
    this.pendingTaskIds = new Set();
  }

  // Dice si una tarea tiene una peticion al servidor en curso
  isTaskPending(taskId) {
    return this.pendingTaskIds.has(taskId);
  }

  // ===== DATOS: comunicacion con el backend =====

  // Hace la peticion fetch y lanza un Error con .status si la respuesta no es 2xx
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

  // Pasa una tarea del backend al formato del front (dueDate del backend es la fecha final)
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

  // Pasa una tarea del front al JSON que espera el backend (sin id)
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

  // Cambia una copia de la tarea, la envia con PUT y solo si el servidor la guarda reemplaza la local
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

  // Busca la tarea con ese id
  getTaskById(taskId) {
    return this.tasks.find((task) => task.id === taskId);
  }

  // Numero visible de la tarea (Tarea 1, Tarea 2...) segun su posicion
  getTaskDisplayNumber(taskId) {
    const index = this.tasks.findIndex((task) => task.id === taskId);
    return index !== -1 ? index + 1 : taskId;
  }

  // ===== ACCIONES SOBRE TAREAS =====

  // Crea la tarea con POST y la guarda con el id que devuelve el servidor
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

  // Guarda lo editado en el modal de detalle; si falta un dato la tarea conserva el que tenia
  updateTaskDetails(taskId, { name, description, status, startDate, endDate, tag }) {
    return this.updateTaskOnServer(taskId, (task) => {
      task.name = name.trim();
      task.description = description.trim();
      if (status === "PORHACER" || status === "COMPLETADA") task.status = status;
      if (startDate) {
        task.startDate = startDate;
        task.endDate = endDate || startDate;
      }
      if (TASK_TAGS.includes(tag)) task.tag = tag;
    });
  }

  // Activa o quita el checklist de una tarea (al quitarlo se borran sus elementos)
  setTaskChecklistEnabled(taskId, enabled) {
    return this.updateTaskOnServer(taskId, (task) => {
      task.hasChecklist = Boolean(enabled);
      if (!task.hasChecklist) task.checklist = [];
    });
  }

  // Agrega un elemento al checklist de la tarea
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

  // Marca o desmarca un elemento del checklist
  toggleChecklistItem(taskId, itemId) {
    return this.updateTaskOnServer(taskId, (task) => {
      const item = task.checklist.find((entry) => entry.id === itemId);
      if (!item) return false;
      item.completed = !item.completed;
    });
  }

  // Borra un elemento del checklist
  deleteChecklistItem(taskId, itemId) {
    return this.updateTaskOnServer(taskId, (task) => {
      task.checklist = task.checklist.filter((entry) => entry.id !== itemId);
    });
  }

  // Cambia la tarea entre Por hacer y Completada
  toggleTaskStatus(taskId) {
    return this.updateTaskOnServer(taskId, (task) => {
      task.status = task.status !== "COMPLETADA" ? "COMPLETADA" : "PORHACER";
    });
  }

  // Borra la tarea con DELETE; si el servidor dice 404 ya no existia y tambien se quita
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

    this.tasks = this.tasks.filter((task) => task.id !== taskId);
    return true;
  }

  // ===== FECHAS Y FILTROS: solo calculan, las fechas van como texto YYYY-MM-DD =====

  // Convierte YYYY-MM-DD en un Date con hora local
  parseDate(dateStr) {
    const [year, month, day] = dateStr.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  // Convierte un Date en texto YYYY-MM-DD
  toDateStr(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  // Suma dias a una fecha (con numero negativo resta)
  addDays(dateStr, days) {
    const date = this.parseDate(dateStr);
    date.setDate(date.getDate() + days);
    return this.toDateStr(date);
  }

  // Lunes y domingo de la semana en la que cae la fecha
  getWeekRange(dateStr) {
    const daysSinceMonday = (this.parseDate(dateStr).getDay() + 6) % 7;
    const start = this.addDays(dateStr, -daysSinceMonday);
    return { start, end: this.addDays(start, 6) };
  }

  // Inicio y fin de la tarea (sin fin termina el mismo dia)
  getTaskRange(task) {
    const start = task.startDate || "";
    return { start, end: task.endDate || start };
  }

  // Dice si la tarea esta completada
  isCompleted(task) {
    return task.status === "COMPLETADA";
  }

  // La tarea esta activa ese dia si cae entre su inicio y su fin
  isActiveOn(task, dateStr) {
    const range = this.getTaskRange(task);
    return range.start <= dateStr && dateStr <= range.end;
  }

  // La tarea toca el rango si comparten al menos un dia
  overlapsRange(task, startStr, endStr) {
    const range = this.getTaskRange(task);
    return range.start <= (endStr || startStr) && range.end >= startStr;
  }

  // Atrasada: sigue pendiente y su fecha final ya paso
  isOverdue(task, todayStr) {
    return task.status === "PORHACER" && this.getTaskRange(task).end < todayStr;
  }

  // Pendientes de Esta semana: las que tocan la semana mas las atrasadas viejas
  isPendingForWeek(task, todayStr, weekStart, weekEnd) {
    if (this.isCompleted(task)) return false;
    return this.overlapsRange(task, weekStart, weekEnd) || this.isOverdue(task, todayStr);
  }

  // Orden de pendientes: atrasadas primero, luego por fecha de inicio y luego por id
  sortPending(tasks, todayStr) {
    return [...tasks].sort((a, b) => {
      const overdueA = this.isOverdue(a, todayStr) ? 0 : 1;
      const overdueB = this.isOverdue(b, todayStr) ? 0 : 1;
      if (overdueA !== overdueB) return overdueA - overdueB;
      if (a.startDate !== b.startDate) return a.startDate < b.startDate ? -1 : 1;
      return a.id - b.id;
    });
  }

  // Orden de completadas: la de fecha mas reciente primero
  sortCompleted(tasks) {
    return [...tasks].sort((a, b) => {
      const endA = this.getTaskRange(a).end;
      const endB = this.getTaskRange(b).end;
      if (endA !== endB) return endA > endB ? -1 : 1;
      return b.id - a.id;
    });
  }

  // Conteos de los filtros de la barra lateral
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

    return { hoy, semana, todas: this.tasks.length, completadas };
  }

  // Progreso semanal: de las tareas que tocan la semana, cuantas estan completadas
  getWeekProgress(weekStart, weekEnd) {
    const weekTasks = this.tasks.filter((task) => this.overlapsRange(task, weekStart, weekEnd));
    const done = weekTasks.filter((task) => this.isCompleted(task)).length;
    return { done, total: weekTasks.length };
  }

  // Porcentaje redondeado, 0 si no hay total
  getPercent(done, total) {
    return total > 0 ? Math.round((done / total) * 100) : 0;
  }

  // ===== CALENDARIO =====

  // Tareas pendientes y completadas activas en un dia (para el punto del calendario)
  getDayTaskCounts(dateStr) {
    let pending = 0;
    let completed = 0;
    for (const task of this.tasks) {
      if (!this.isActiveOn(task, dateStr)) continue;
      if (this.isCompleted(task)) completed++;
      else pending++;
    }
    return { pending, completed };
  }

  // 42 dias desde el lunes, asi todos los meses miden igual y la barra no salta
  getMonthGridDates(monthStr) {
    const gridStart = this.getWeekRange(`${monthStr}-01`).start;
    return Array.from({ length: 42 }, (_, i) => this.addDays(gridStart, i));
  }

  // Mueve un mes YYYY-MM hacia adelante o atras (Date resuelve el cambio de anio)
  shiftMonth(monthStr, delta) {
    const [year, month] = monthStr.split("-").map(Number);
    return this.toDateStr(new Date(year, month - 1 + delta, 1)).slice(0, 7);
  }

  // ===== COLUMNAS DEL TABLERO =====

  // Arma las columnas de cada filtro; addDate es la fecha del boton Anadir aqui (null = sin boton)
  getColumns(view, todayStr, selectedDay = null) {
    const tomorrowStr = this.addDays(todayStr, 1);
    const week = this.getWeekRange(todayStr);
    const pending = this.tasks.filter((task) => !this.isCompleted(task));
    const completed = this.tasks.filter((task) => this.isCompleted(task));
    const column = (key, title, dotVar, tasks, addDate, emptyText) => ({ key, title, dotVar, tasks, addDate, emptyText });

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
      // Si el dia ya paso, Anadir aqui propone hoy porque no se crean tareas en el pasado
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

    // Filtro por defecto: Esta semana
    const weekPending = pending.filter((task) => this.isPendingForWeek(task, todayStr, week.start, week.end));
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

  // ===== HTML DE TARJETAS Y FILAS =====

  // Escapa lo que escribe el usuario para que se vea como texto y no se ejecute como HTML
  escapeHtml(text) {
    return String(text ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Fecha de un solo dia: Hoy, Manana o Mie 9 dic (con el anio si no es el actual)
  formatFriendlyDay(dateStr, todayStr) {
    if (!dateStr) return "";
    if (dateStr === todayStr) return "Hoy";
    if (dateStr === this.addDays(todayStr, 1)) return "Mañana";

    const date = this.parseDate(dateStr);
    const yearSuffix = dateStr.slice(0, 4) !== todayStr.slice(0, 4) ? ` ${date.getFullYear()}` : "";
    return `${SHORT_DAY_NAMES[date.getDay()]} ${date.getDate()} ${SHORT_MONTH_NAMES[date.getMonth()]}${yearSuffix}`;
  }

  // Fecha de la tarea: un dia, 10 - 16 dic, 28 nov - 3 dic o con anios si cruza de anio
  formatTaskDate(task, todayStr) {
    const range = this.getTaskRange(task);
    if (!range.start) return "";
    if (range.start === range.end) return this.formatFriendlyDay(range.start, todayStr);

    const start = this.parseDate(range.start);
    const end = this.parseDate(range.end);
    const startMonth = SHORT_MONTH_NAMES[start.getMonth()];
    const endMonth = SHORT_MONTH_NAMES[end.getMonth()];

    if (start.getFullYear() !== end.getFullYear()) {
      return `${start.getDate()} ${startMonth} ${start.getFullYear()} – ${end.getDate()} ${endMonth} ${end.getFullYear()}`;
    }

    const yearSuffix = end.getFullYear() !== Number(todayStr.slice(0, 4)) ? ` ${end.getFullYear()}` : "";
    if (start.getMonth() === end.getMonth()) {
      return `${start.getDate()} – ${end.getDate()} ${endMonth}${yearSuffix}`;
    }
    return `${start.getDate()} ${startMonth} – ${end.getDate()} ${endMonth}${yearSuffix}`;
  }

  // Piezas que comparten la tarjeta y la fila: datos, circulo de completar, etiquetas y fecha
  getTaskViewData(task, todayStr) {
    const isCompleted = this.isCompleted(task);
    const isOverdue = this.isOverdue(task, todayStr);
    const checklist = Array.isArray(task.checklist) ? task.checklist : [];
    const doneItems = checklist.filter((item) => item.completed).length;
    const checkLabel = isCompleted ? "Desmarcar y volver a pendiente" : "Marcar como completada";

    return {
      stateClass: isCompleted ? " is-completed" : "",
      doneItems,
      totalItems: checklist.length,
      percent: this.getPercent(doneItems, checklist.length),
      checkHtml: `<button type="button" class="task-check" data-action="toggle" aria-label="${checkLabel}" title="${checkLabel}"><i class="bi bi-check-lg"></i></button>`,
      tagsHtml: `<span class="tag tag-${task.tag.toLowerCase()}">${task.tag}</span>${isOverdue ? `<span class="tag tag-overdue">Atrasada</span>` : ""}`,
      dateHtml: `<span class="task-date${isOverdue ? " is-overdue" : ""}"><i class="bi bi-calendar3 me-1"></i>${this.formatTaskDate(task, todayStr)}</span>`
    };
  }

  // HTML de la tarjeta (vista Tablero); data-action le dice a app.js que hacer al clic
  createTaskHtml(task, todayStr) {
    const data = this.getTaskViewData(task, todayStr);
    const description = task.description ? `<p class="task-desc">${this.escapeHtml(task.description)}</p>` : "";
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
      <article class="task-card${data.stateClass}" data-task-id="${task.id}">
        <div class="task-card-top">${data.tagsHtml}${data.checkHtml}</div>
        <button type="button" class="task-title" data-action="open">${this.escapeHtml(task.name)}</button>
        ${description}
        ${checklistHtml}
        <div class="task-footer">
          ${data.dateHtml}
          <button type="button" class="task-details" data-action="open">Detalles &rarr;</button>
        </div>
      </article>
    `;
  }

  // HTML de la fila compacta (vista Lista): circulo, titulo, etiquetas, checklist, fecha y flecha
  createTaskRowHtml(task, todayStr) {
    const data = this.getTaskViewData(task, todayStr);
    const safeName = this.escapeHtml(task.name);
    const checklistHtml = task.hasChecklist
      ? `<span class="task-row-checklist" title="Checklist"><i class="bi bi-list-check"></i> ${data.doneItems}/${data.totalItems}</span>`
      : "";

    return `
      <article class="task-row${data.stateClass}" data-task-id="${task.id}">
        ${data.checkHtml}
        <button type="button" class="task-title" data-action="open">${safeName}</button>
        <div class="task-row-meta">${data.tagsHtml}${checklistHtml}${data.dateHtml}</div>
        <button type="button" class="task-row-open" data-action="open" aria-label="Ver detalles de ${safeName}">
          <i class="bi bi-chevron-right"></i>
        </button>
      </article>
    `;
  }

  // Carga las tareas con GET y las ordena por id para que la numeracion sea estable
  async load() {
    const apiTasks = await this.request(API_URL);
    const list = Array.isArray(apiTasks) ? apiTasks : [];
    this.tasks = list
      .map((apiTask) => this.fromApi(apiTask))
      .sort((a, b) => a.id - b.id);
  }
}

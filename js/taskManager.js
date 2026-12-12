// URL base de la API del backend (Spring Boot desplegado en Render)
const API_URL = "https://backadministradortareas.onrender.com/api/tasks";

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

  // Crea la tarea en el backend con POST y la agrega usando el id que devuelve el servidor
  async addTask(name, description, startDate, endDate = "") {
    const effectiveEnd = endDate || startDate;

    const createdTask = await this.request(API_URL, {
      method: "POST",
      body: {
        name: name.trim(),
        description: description.trim(),
        startDate: startDate,
        dueDate: effectiveEnd,
        status: "PORHACER",
        hasChecklist: false,
        checklist: []
      }
    });

    const task = this.fromApi(createdTask);
    this.tasks.push(task);
    return task;
  }

  // Actualiza titulo, descripcion y estado de una tarea existente (PUT)
  updateTaskDetails(taskId, { name, description, status }) {
    return this.updateTaskOnServer(taskId, (task) => {
      task.name = name.trim();
      task.description = description.trim();
      if (status === "PORHACER" || status === "COMPLETADA") {
        task.status = status;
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

  // Genera el HTML de cada tarjeta de tarea
  createTaskHtml(task, displayNumber = task.id) {
    const displayDate =
      task.startDate && task.endDate
        ? this.buildDueDateLabel(task.startDate, task.endDate)
        : task.dueDate;

    const isCompleted = task.status === "COMPLETADA";
    const completedClass = isCompleted ? " task-completed" : "";
    const toggleBtnClass = isCompleted ? "btn-outline-secondary" : "btn-outline-success";
    const toggleIconClass = isCompleted ? "bi-clock-history" : "bi-check-lg";
    const toggleTitle = isCompleted
      ? "Desmarcar y volver a pendiente"
      : "Marcar como completada";
    const statusBadgeClass = isCompleted ? "bg-success text-white" : "bg-light text-dark";

    const checklist = Array.isArray(task.checklist) ? task.checklist : [];
    const completedCount = checklist.filter((item) => item.completed).length;
    const showChecklistBadge = Boolean(task.hasChecklist) || checklist.length > 0;
    const checklistBadge = showChecklistBadge
      ? `<span class="badge bg-light text-dark small ms-1"><i class="bi bi-check2-square"></i> ${completedCount}/${checklist.length}</span>`
      : "";

    return `
      <div class="col-md-6">
        <div class="card border-secondary p-3 position-relative${completedClass}" data-task-id="${task.id}">
          <div class="position-absolute top-0 end-0 m-2 d-flex align-items-center gap-1">
            <button
              type="button"
              class="btn btn-outline-danger btn-sm rounded-circle delete-button"
              aria-label="Eliminar tarea"
              title="Eliminar tarea"
            >
              <i class="bi bi-trash"></i>
            </button>

            <button
              type="button"
              class="btn ${toggleBtnClass} btn-sm btn-toggle-complete"
              aria-label="Marcar o desmarcar tarea completada"
              title="${toggleTitle}"
            >
              <i class="bi ${toggleIconClass}"></i>
            </button>
          </div>

          <h6 class="text-muted fw-bold">Tarea ${displayNumber} ${checklistBadge}</h6>
          <h5 class="card-title">${task.name}</h5>
          <p class="card-text fw-semibold text-muted small">${task.description}</p>

          <div class="mt-2 mb-2 pt-2 border-top border-light d-flex align-items-center justify-content-between gap-2">
            <span class="badge bg-secondary text-dark small"><i class="bi bi-clock"></i> ${displayDate}</span>
            <span class="badge ${statusBadgeClass} small fw-bold">${task.status}</span>
          </div>

          <button type="button" class="btn btn-outline-light mx-auto btn-sm btn-detail-task">Detalles</button>
        </div>
      </div>
    `;
  }

  // Pinta todas las tareas dentro de #tasksContainer
  render() {
    const tasksContainer = document.querySelector("#tasksContainer");
    if (!tasksContainer) return;

    const tasksHtmlList = this.tasks.map((task, index) =>
      this.createTaskHtml(task, index + 1)
    );
    tasksContainer.innerHTML = tasksHtmlList.join("");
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
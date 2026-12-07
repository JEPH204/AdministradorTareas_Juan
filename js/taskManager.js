class TaskManager {
  // Inicializa el arreglo de tareas y el contador de IDs
  constructor(currentId = 0) {
    this.tasks = [];
    this.currentId = currentId;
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

  // Incrementa currentId y agrega una tarea con checklist opcional desactivado por defecto
  addTask(name, description, dueDate, status, startDate = "", endDate = "") {
    this.currentId++;
    const effectiveStart = startDate || dueDate;
    const effectiveEnd = endDate || effectiveStart;
    const formattedDueDate =
      this.buildDueDateLabel(effectiveStart, effectiveEnd) || dueDate;

    this.tasks.push({
      id: this.currentId,
      name: name,
      description: description,
      dueDate: formattedDueDate,
      startDate: effectiveStart,
      endDate: effectiveEnd,
      status: "PORHACER",
      hasChecklist: false,
      checklist: []
    });
  }

  // Actualiza titulo, descripcion y estado de una tarea existente
  updateTaskDetails(taskId, { name, description, status }) {
    const targetTask = this.getTaskById(taskId);
    if (!targetTask) return false;

    targetTask.name = name.trim();
    targetTask.description = description.trim();
    if (status === "PORHACER" || status === "COMPLETADA") {
      targetTask.status = status;
    }
    return true;
  }

  // Activa o desactiva el checklist opcional de una tarea
  setTaskChecklistEnabled(taskId, enabled) {
    const targetTask = this.getTaskById(taskId);
    if (!targetTask) return false;

    if (!Array.isArray(targetTask.checklist)) {
      targetTask.checklist = [];
    }

    targetTask.hasChecklist = Boolean(enabled);
    if (!targetTask.hasChecklist) {
      targetTask.checklist = [];
    }
    return true;
  }

  // Agrega un elemento al checklist de una tarea y marca que tiene checklist activo
  addChecklistItem(taskId, text) {
    const targetTask = this.getTaskById(taskId);
    const cleanText = (text || "").trim();
    if (!targetTask || !cleanText) return false;

    if (!Array.isArray(targetTask.checklist)) {
      targetTask.checklist = [];
    }

    targetTask.hasChecklist = true;
    targetTask.checklist.push({
      id: Date.now() + Math.floor(Math.random() * 1000),
      text: cleanText,
      completed: false
    });
    return true;
  }

  // Alterna el estado completado de un elemento del checklist
  toggleChecklistItem(taskId, itemId) {
    const targetTask = this.getTaskById(taskId);
    if (!targetTask || !Array.isArray(targetTask.checklist)) return false;

    const item = targetTask.checklist.find((entry) => entry.id === itemId);
    if (!item) return false;

    item.completed = !item.completed;
    return true;
  }

  // Elimina un elemento del checklist de una tarea
  deleteChecklistItem(taskId, itemId) {
    const targetTask = this.getTaskById(taskId);
    if (!targetTask || !Array.isArray(targetTask.checklist)) return false;

    targetTask.checklist = targetTask.checklist.filter((entry) => entry.id !== itemId);
    return true;
  }

  // Recupera la tarea con getTaskById(taskId) y alterna su estado
  toggleTaskStatus(taskId) {
    const targetTask = this.getTaskById(taskId);
    if (!targetTask) return false;

    const isNowCompleted = targetTask.status !== "COMPLETADA";
    targetTask.status = isNowCompleted ? "COMPLETADA" : "PORHACER";
    return isNowCompleted;
  }

  // Crea un nuevo arreglo conservando solo las tareas cuyo id sea distinto a taskId
  deleteTask(taskId) {
    const newTasks = [];
    for (let task of this.tasks) {
      if (task.id !== taskId) {
        newTasks.push(task);
      }
    }
    this.tasks = newTasks;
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

  // Guarda las tareas y currentId en localStorage
  save() {
    try {
      localStorage.setItem("tasks", JSON.stringify(this.tasks));
      localStorage.setItem("currentId", String(this.currentId));
    } catch (error) {
      console.error("No se pudieron guardar las tareas en localStorage:", error);
    }
  }

  // Carga las tareas y currentId desde localStorage y normaliza campos opcionales
  load() {
    try {
      const tasksJson = localStorage.getItem("tasks");
      const savedCurrentId = localStorage.getItem("currentId");

      if (tasksJson) {
        const parsedTasks = JSON.parse(tasksJson);
        if (Array.isArray(parsedTasks)) {
          this.tasks = parsedTasks.map((task) => {
            const items = Array.isArray(task.checklist) ? task.checklist : [];
            return {
              ...task,
              checklist: items,
              hasChecklist:
                typeof task.hasChecklist === "boolean"
                  ? task.hasChecklist
                  : items.length > 0
            };
          });
        }
      }

      if (savedCurrentId !== null && savedCurrentId !== "") {
        const parsedId = Number(savedCurrentId);
        if (!Number.isNaN(parsedId)) {
          this.currentId = parsedId;
        }
      } else if (this.tasks.length > 0) {
        this.currentId = Math.max(...this.tasks.map((task) => Number(task.id) || 0));
      }
    } catch (error) {
      console.error("No se pudieron cargar las tareas desde localStorage:", error);
      this.tasks = [];
    }
  }
}
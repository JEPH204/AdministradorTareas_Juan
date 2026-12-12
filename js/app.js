// Instancia principal de TaskManager para gestionar las tareas
const taskManager = new TaskManager();

// Referencias a elementos del formulario, alertas y contenedores en el DOM
const taskForm = document.querySelector("#taskForm");
const alertError = document.querySelector("#alertError");
const todayTasksList = document.querySelector("#todayTasksList");
const tasksContainer = document.querySelector("#tasksContainer");

const newTaskNameInput = document.querySelector("#newTaskNameInput");
const newTaskDescriptionInput = document.querySelector("#newTaskDescriptionInput");
const newTaskStartDateInput = document.querySelector("#newTaskStartDateInput");
const newTaskEndDateInput = document.querySelector("#newTaskEndDateInput");
const toggleRangeBtn = document.querySelector("#toggleRangeBtn");
const endDateWrapper = document.querySelector("#endDateWrapper");

// Modal "Nueva tarea" que contiene el formulario
const newTaskModalEl = document.querySelector("#newTaskModal");
const newTaskModal =
    newTaskModalEl && typeof bootstrap !== "undefined"
        ? bootstrap.Modal.getOrCreateInstance(newTaskModalEl)
        : null;

// Referencias del modal de detalles y checklist opcional
const taskDetailModalEl = document.querySelector("#taskDetailModal");
const taskDetailModal =
    taskDetailModalEl && typeof bootstrap !== "undefined"
        ? new bootstrap.Modal(taskDetailModalEl)
        : null;

const detailTaskNumberBadge = document.querySelector("#detailTaskNumberBadge");
const detailTaskNameInput = document.querySelector("#detailTaskNameInput");
const detailTaskStatusSelect = document.querySelector("#detailTaskStatusSelect");
const detailTaskDateBadge = document.querySelector("#detailTaskDateBadge");
const detailTaskDescriptionInput = document.querySelector("#detailTaskDescriptionInput");
const enableChecklistBtn = document.querySelector("#enableChecklistBtn");
const removeChecklistBtn = document.querySelector("#removeChecklistBtn");
const checklistSection = document.querySelector("#checklistSection");
const saveTaskDetailsBtn = document.querySelector("#saveTaskDetailsBtn");
const checklistProgressText = document.querySelector("#checklistProgressText");
const checklistProgressBar = document.querySelector("#checklistProgressBar");
const checklistItemsContainer = document.querySelector("#checklistItemsContainer");
const addChecklistItemForm = document.querySelector("#addChecklistItemForm");
const newChecklistItemInput = document.querySelector("#newChecklistItemInput");

let activeDetailTaskId = null;

// Devuelve la fecha local de hoy en formato YYYY-MM-DD
function getTodayDateStr() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

// Configura el atributo min de los inputs de fecha para evitar dias pasados
function syncDateInputsMin() {
    const todayStr = getTodayDateStr();
    if (newTaskStartDateInput) {
        newTaskStartDateInput.min = todayStr;
    }
    if (newTaskEndDateInput) {
        newTaskEndDateInput.min =
            newTaskStartDateInput && newTaskStartDateInput.value
                ? newTaskStartDateInput.value
                : todayStr;
    }
}

syncDateInputsMin();

// Funcion unificada para mostrar alertas con SweetAlert2
function showSwalAlert(title, text, icon = "warning") {
    if (typeof Swal !== "undefined") {
        Swal.fire({
            icon: icon,
            title: title,
            text: text,
            confirmButtonText: "Entendido",
            confirmButtonColor: "#dc3545"
        });
    } else {
        alert(text);
    }
}

// Revisa si dos rangos de fechas (YYYY-MM-DD) comparten al menos un dia
function doDateRangesOverlap(startA, endA, startB, endB) {
    const effectiveStartA = startA;
    const effectiveEndA = endA || startA;
    const effectiveStartB = startB;
    const effectiveEndB = endB || startB;

    return effectiveStartA <= effectiveEndB && effectiveEndA >= effectiveStartB;
}

// Comprueba si ya existe una tarea con el mismo nombre en dias que se cruzan
function hasDuplicateTaskInDateRange(name, startDate, endDate) {
    const normalizedName = name.trim().toLowerCase();
    const effectiveEnd = endDate && endDate.trim() !== "" ? endDate : startDate;

    return taskManager.tasks.some((task) => {
        const taskName = (task.name || "").trim().toLowerCase();
        if (taskName !== normalizedName) return false;

        const taskStart = task.startDate || task.dueDate;
        const taskEnd = task.endDate || taskStart;

        return doDateRangesOverlap(taskStart, taskEnd, startDate, effectiveEnd);
    });
}

// Muestra u oculta el campo "hasta" cuando se alterna el modo rango de fechas
if (toggleRangeBtn && endDateWrapper && newTaskEndDateInput) {
    toggleRangeBtn.addEventListener("click", () => {
        const isHidden = endDateWrapper.classList.toggle("d-none");
        if (isHidden) {
            newTaskEndDateInput.value = "";
            toggleRangeBtn.innerHTML = `<i class="bi bi-calendar-range"></i> Elegir rango de fechas`;
        } else {
            syncDateInputsMin();
            toggleRangeBtn.innerHTML = `<i class="bi bi-x-circle"></i> Quitar rango de fechas`;
        }
    });
}

// Mantiene sincronizado el minimo de fecha fin cuando cambia la fecha principal
if (newTaskStartDateInput) {
    newTaskStartDateInput.addEventListener("change", () => {
        syncDateInputsMin();
    });
}

// Valida campos obligatorios, fechas y duplicados
function validFormFieldInput(data) {
    const todayStr = getTodayDateStr();

    if (
        data.name.trim() === "" ||
        data.description.trim() === "" ||
        data.startDate.trim() === ""
    ) {
        showSwalAlert(
            "Campos incompletos",
            "Completa todos los campos requeridos."
        );
        return false;
    }

    if (data.startDate < todayStr) {
        showSwalAlert(
            "Fecha no valida",
            "No puedes seleccionar una fecha anterior a la fecha actual."
        );
        return false;
    }

    if (data.endDate.trim() !== "") {
        if (data.endDate < todayStr) {
            showSwalAlert(
                "Rango de fechas no valido",
                "La fecha final del rango no puede ser anterior a la fecha actual."
            );
            return false;
        }
        if (data.endDate < data.startDate) {
            showSwalAlert(
                "Rango de fechas invertido",
                "La fecha final no puede ser anterior a la fecha inicial."
            );
            return false;
        }
    }

    const effectiveEndDate =
        data.endDate.trim() !== "" ? data.endDate : data.startDate;

    if (hasDuplicateTaskInDateRange(data.name, data.startDate, effectiveEndDate)) {
        showSwalAlert(
            "Tarea duplicada",
            "Ya existe una tarea con ese nombre en una fecha que coincide con la seleccionada."
        );
        return false;
    }

    return true;
}

// Verifica si la fecha de hoy coincide o queda dentro del rango de la tarea
function isTaskForToday(task, todayStr) {
    if (task.startDate && task.endDate) {
        return task.startDate <= todayStr && todayStr <= task.endDate;
    }
    return task.dueDate === todayStr;
}

// Filtra las tareas pendientes de hoy y las pinta en MIS TAREAS HOY
function renderTodayTasks() {
    if (!todayTasksList) return;

    const todayStr = getTodayDateStr();

    const todayPendingTasks = taskManager.tasks.filter(
        (task) => isTaskForToday(task, todayStr) && task.status !== "COMPLETADA"
    );

    if (todayPendingTasks.length === 0) {
        todayTasksList.innerHTML = `<li class="text-muted py-2">Sin tareas pendientes para hoy.</li>`;
        return;
    }

    todayPendingTasks.sort((a, b) => a.id - b.id);

    todayTasksList.innerHTML = todayPendingTasks
        .map((task) => {
            const shortDate =
                task.startDate && task.endDate
                    ? taskManager.buildDueDateLabel(task.startDate, task.endDate)
                    : task.dueDate;

            return `
                <li class="d-flex justify-content-between align-items-center gap-2 py-2 today-item">
                    <span class="text-truncate fw-semibold flex-grow-1" title="${task.name}">${task.name}</span>
                    <span class="text-nowrap text-muted small">
                        <i class="bi bi-clock text-warning"></i> ${shortDate}
                    </span>
                    <span class="badge bg-warning text-dark fw-bold text-nowrap">
                        <i class="bi bi-check2-square"></i> ${task.status}
                    </span>
                </li>
            `;
        })
        .join("");
}

// Muestra u oculta el bloque del checklist segun si la tarea lo tiene activado
function syncChecklistVisibility(task) {
    const isEnabled = Boolean(task && task.hasChecklist);

    if (checklistSection) {
        checklistSection.classList.toggle("d-none", !isEnabled);
    }

    if (enableChecklistBtn) {
        enableChecklistBtn.classList.toggle("d-none", isEnabled);
    }
}

// Pinta el progreso y los elementos del checklist dentro del modal de detalles
function renderTaskChecklist(task) {
    if (!task) return;
    syncChecklistVisibility(task);

    if (!task.hasChecklist || !checklistItemsContainer || !checklistProgressText || !checklistProgressBar) {
        return;
    }

    const checklist = Array.isArray(task.checklist) ? task.checklist : [];
    const total = checklist.length;
    const completed = checklist.filter((item) => item.completed).length;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

    checklistProgressText.textContent = `${percent}% (${completed}/${total})`;
    checklistProgressBar.style.width = `${percent}%`;
    checklistProgressBar.setAttribute("aria-valuenow", String(percent));

    if (total === 0) {
        checklistItemsContainer.innerHTML = `<li class="list-group-item text-muted small px-0">Sin elementos en el checklist todavia.</li>`;
        return;
    }

    checklistItemsContainer.innerHTML = checklist
        .map((item) => {
            const checkedAttr = item.completed ? "checked" : "";
            const textClass = item.completed ? "text-decoration-line-through text-muted" : "";

            return `
                <li class="list-group-item d-flex justify-content-between align-items-center gap-2 px-0" data-checklist-id="${item.id}">
                    <div class="form-check m-0 flex-grow-1">
                        <input class="form-check-input checklist-toggle" type="checkbox" id="chk-${item.id}" ${checkedAttr}>
                        <label class="form-check-label small ${textClass}" for="chk-${item.id}">
                            ${item.text}
                        </label>
                    </div>
                    <button type="button" class="btn btn-outline-danger btn-sm py-0 px-2 checklist-delete" title="Eliminar elemento" aria-label="Eliminar elemento">
                        <i class="bi bi-x-lg"></i>
                    </button>
                </li>
            `;
        })
        .join("");
}

// Abre el modal de detalles cargando los datos actuales de la tarea
function openTaskDetailModal(taskId) {
    const task = taskManager.getTaskById(taskId);
    if (!task || !taskDetailModal) return;

    activeDetailTaskId = task.id;
    const displayNum = taskManager.getTaskDisplayNumber(task.id);

    if (detailTaskNumberBadge) detailTaskNumberBadge.textContent = `Tarea ${displayNum}`;
    if (detailTaskNameInput) detailTaskNameInput.value = task.name || "";
    if (detailTaskStatusSelect) detailTaskStatusSelect.value = task.status || "PORHACER";
    if (detailTaskDateBadge) {
        detailTaskDateBadge.textContent =
            task.startDate && task.endDate
                ? taskManager.buildDueDateLabel(task.startDate, task.endDate)
                : task.dueDate || "";
    }
    if (detailTaskDescriptionInput) detailTaskDescriptionInput.value = task.description || "";
    if (newChecklistItemInput) newChecklistItemInput.value = "";

    renderTaskChecklist(task);
    taskDetailModal.show();
}

// Muestra un mensaje de error segun la respuesta del servidor
function showServerError(error) {
    console.error(error);

    if (error && error.status === 400) {
        showSwalAlert("Datos no validos", "El servidor rechazo los datos de la tarea.", "error");
    } else if (error && error.status === 404) {
        showSwalAlert("Tarea no encontrada", "La tarea ya no existe en el servidor. Recarga la pagina.", "error");
    } else {
        showSwalAlert(
            "Error de conexion",
            "No se pudo comunicar con el servidor. Verifica que el backend este encendido e intenta de nuevo.",
            "error"
        );
    }
}

// Vuelve a pintar las tarjetas, MIS TAREAS HOY y el checklist si el modal muestra esa tarea
function refreshTaskViews(taskId) {
    taskManager.render();
    renderTodayTasks();
    if (taskId !== undefined && activeDetailTaskId === taskId) {
        renderTaskChecklist(taskManager.getTaskById(taskId));
    }
}

// Boton de crear tarea y bandera de carga inicial: mientras se cargan las tareas no se
// permite crear, porque si el GET termina despues del POST la tarea nueva desapareceria
const addTaskButton = taskForm ? taskForm.querySelector(".btn-add-task") : null;
let isLoadingTasks = false;

// Carga las tareas desde el backend (GET) y pinta la interfaz al iniciar.
// Muestra "Cargando tareas..." porque Render (plan gratuito) puede tardar ~50 s en despertar.
async function initApp() {
    isLoadingTasks = true;
    if (addTaskButton) addTaskButton.disabled = true;

    if (tasksContainer) {
        tasksContainer.innerHTML = `
            <div class="col-12 text-muted py-3">
                <span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                Cargando tareas... la primera carga puede tardar hasta un minuto.
            </div>`;
    }
    if (todayTasksList) {
        todayTasksList.innerHTML = `<li class="text-muted py-2">Cargando...</li>`;
    }

    try {
        await taskManager.load();
    } catch (error) {
        console.error("No se pudieron cargar las tareas:", error);
        showSwalAlert(
            "Sin conexion con el servidor",
            "No se pudieron cargar las tareas. Verifica tu conexion e intenta recargar la pagina en unos segundos.",
            "error"
        );
    } finally {
        isLoadingTasks = false;
        if (addTaskButton) addTaskButton.disabled = false;
    }
    taskManager.render();
    renderTodayTasks();
}

initApp();

// Evita enviar dos POST si se hace doble submit mientras el servidor responde
let isSubmittingTask = false;

// Escucha el evento submit del formulario para validar, enviar (POST) y pintar la tarea
if (taskForm) {
    taskForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (isSubmittingTask || isLoadingTasks) return;

        const taskData = {
            name: newTaskNameInput.value,
            description: newTaskDescriptionInput.value,
            startDate: newTaskStartDateInput.value,
            endDate: newTaskEndDateInput ? newTaskEndDateInput.value : ""
        };

        const esValido = validFormFieldInput(taskData);

        if (!esValido) {
            if (alertError) {
                alertError.classList.add("d-none");
            }
        } else {
            if (alertError) {
                alertError.classList.add("d-none");
            }

            const effectiveEndDate =
                taskData.endDate.trim() !== "" ? taskData.endDate : taskData.startDate;

            isSubmittingTask = true;
            try {
                await taskManager.addTask(
                    taskData.name,
                    taskData.description,
                    taskData.startDate,
                    effectiveEndDate
                );
            } catch (error) {
                // No se limpia el formulario para no perder lo escrito
                showServerError(error);
                return;
            } finally {
                isSubmittingTask = false;
            }

            taskManager.render();
            renderTodayTasks();

            taskForm.reset();
            if (endDateWrapper && !endDateWrapper.classList.contains("d-none")) {
                endDateWrapper.classList.add("d-none");
                if (toggleRangeBtn) {
                    toggleRangeBtn.innerHTML = `<i class="bi bi-calendar-range"></i> Elegir rango de fechas`;
                }
            }
            syncDateInputsMin();

            // Cierra el modal "Nueva tarea" porque la tarea ya se guardo
            if (newTaskModal) newTaskModal.hide();
        }
    });
}

// Delegacion de eventos en #tasksContainer para detalles, completar o eliminar tareas
if (tasksContainer) {
    tasksContainer.addEventListener("click", async (event) => {
        const detailButton = event.target.closest(".btn-detail-task");
        if (detailButton) {
            const card = detailButton.closest("[data-task-id]");
            if (!card) return;
            openTaskDetailModal(Number(card.dataset.taskId));
            return;
        }

        const toggleButton = event.target.closest(".btn-toggle-complete");
        if (toggleButton) {
            const card = toggleButton.closest("[data-task-id]");
            if (!card) return;

            const taskId = Number(card.dataset.taskId);
            try {
                await taskManager.toggleTaskStatus(taskId);
            } catch (error) {
                showServerError(error);
            }
            refreshTaskViews(taskId);
            return;
        }

        const deleteButton = event.target.closest(".delete-button");
        if (deleteButton) {
            const parentTask = deleteButton.closest("[data-task-id]");
            if (!parentTask) return;

            const taskId = Number(parentTask.dataset.taskId);
            const taskFound = taskManager.getTaskById(taskId);
            const taskLabel = taskFound ? `"${taskFound.name}"` : `la Tarea ${taskId}`;

            let confirmed = false;
            if (typeof Swal !== "undefined") {
                const result = await Swal.fire({
                    icon: "warning",
                    title: "¿Eliminar tarea?",
                    text: `¿Seguro que deseas eliminar ${taskLabel}?`,
                    showCancelButton: true,
                    confirmButtonText: "Si, eliminar",
                    cancelButtonText: "Cancelar",
                    confirmButtonColor: "#dc3545",
                    cancelButtonColor: "#495057"
                });
                confirmed = result.isConfirmed;
            } else {
                confirmed = confirm(`¿Seguro que deseas eliminar ${taskLabel}?`);
            }

            if (!confirmed) return;

            try {
                await taskManager.deleteTask(taskId);
            } catch (error) {
                showServerError(error);
                return;
            }

            taskManager.render();
            renderTodayTasks();
        }
    });
}

// Activa el checklist opcional para la tarea abierta
if (enableChecklistBtn) {
    enableChecklistBtn.addEventListener("click", async () => {
        if (activeDetailTaskId === null) return;
        const taskId = activeDetailTaskId;

        let updated = false;
        try {
            updated = await taskManager.setTaskChecklistEnabled(taskId, true);
        } catch (error) {
            showServerError(error);
        }

        refreshTaskViews(taskId);
        if (updated && newChecklistItemInput) newChecklistItemInput.focus();
    });
}

// Quita el checklist opcional de la tarea abierta
if (removeChecklistBtn) {
    removeChecklistBtn.addEventListener("click", async () => {
        if (activeDetailTaskId === null) return;
        const taskId = activeDetailTaskId;

        try {
            await taskManager.setTaskChecklistEnabled(taskId, false);
        } catch (error) {
            showServerError(error);
        }
        refreshTaskViews(taskId);
    });
}

// Guarda cambios de titulo, descripcion y estado desde el modal de detalles
if (saveTaskDetailsBtn) {
    saveTaskDetailsBtn.addEventListener("click", async () => {
        if (activeDetailTaskId === null) return;
        const taskId = activeDetailTaskId;

        const updatedName = detailTaskNameInput ? detailTaskNameInput.value.trim() : "";
        const updatedDescription = detailTaskDescriptionInput ? detailTaskDescriptionInput.value.trim() : "";
        const updatedStatus = detailTaskStatusSelect ? detailTaskStatusSelect.value : "PORHACER";

        if (!updatedName) {
            showSwalAlert("Titulo requerido", "El titulo de la tarea no puede quedar vacio.");
            return;
        }

        try {
            const saved = await taskManager.updateTaskDetails(taskId, {
                name: updatedName,
                description: updatedDescription,
                status: updatedStatus
            });
            if (saved) {
                showSwalAlert("Cambios guardados", "Los detalles de la tarea se actualizaron.", "success");
            }
        } catch (error) {
            // El modal queda abierto con lo escrito para poder reintentar
            showServerError(error);
        }
        refreshTaskViews(taskId);
    });
}

// Agrega un nuevo elemento al checklist desde el modal (PUT)
if (addChecklistItemForm) {
    addChecklistItemForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (activeDetailTaskId === null || !newChecklistItemInput) return;
        const taskId = activeDetailTaskId;

        const text = newChecklistItemInput.value.trim();
        if (!text) return;

        try {
            const added = await taskManager.addChecklistItem(taskId, text);
            if (added) newChecklistItemInput.value = "";
        } catch (error) {
            showServerError(error);
        }
        refreshTaskViews(taskId);
    });
}

// Marca o elimina elementos del checklist dentro del modal (PUT)
if (checklistItemsContainer) {
    checklistItemsContainer.addEventListener("change", async (event) => {
        const toggleInput = event.target.closest(".checklist-toggle");
        if (!toggleInput || activeDetailTaskId === null) return;
        const taskId = activeDetailTaskId;

        const row = toggleInput.closest("[data-checklist-id]");
        if (!row) return;

        const itemId = Number(row.dataset.checklistId);
        try {
            await taskManager.toggleChecklistItem(taskId, itemId);
        } catch (error) {
            showServerError(error);
        }
        // Si fallo o se ignoro (peticion pendiente), esto devuelve la casilla a su estado real
        refreshTaskViews(taskId);
    });

    checklistItemsContainer.addEventListener("click", async (event) => {
        const deleteBtn = event.target.closest(".checklist-delete");
        if (!deleteBtn || activeDetailTaskId === null) return;
        const taskId = activeDetailTaskId;

        const row = deleteBtn.closest("[data-checklist-id]");
        if (!row) return;

        const itemId = Number(row.dataset.checklistId);
        try {
            await taskManager.deleteChecklistItem(taskId, itemId);
        } catch (error) {
            showServerError(error);
        }
        refreshTaskViews(taskId);
    });
}

// Tema claro / oscuro: se aplica solo en <html data-bs-theme> y se recuerda en localStorage.
// El script del <head> ya aplico el tema guardado antes de pintar (sin parpadeo).
const THEME_STORAGE_KEY = "theme";

// Botones Claro / Oscuro de la barra lateral (cada uno dice su tema en data-theme-value)
const themeButtons = document.querySelectorAll("[data-theme-value]");

// Pone el tema en <html>, lo guarda y marca como activo el boton que corresponde
function applyThemeState(theme) {
    document.documentElement.setAttribute("data-bs-theme", theme);
    try {
        localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch (error) {
        console.error("No se pudo guardar el tema:", error);
    }

    themeButtons.forEach((button) => {
        const isActive = button.dataset.themeValue === theme;
        button.classList.toggle("is-active", isActive);
        button.setAttribute("aria-pressed", String(isActive));
    });
}

// Al hacer clic en Claro u Oscuro se cambia el tema
themeButtons.forEach((button) => {
    button.addEventListener("click", () => {
        applyThemeState(button.dataset.themeValue);
    });
});

// Al cargar, los botones arrancan marcando el tema que ya tiene <html>
applyThemeState(document.documentElement.getAttribute("data-bs-theme") === "light" ? "light" : "dark");
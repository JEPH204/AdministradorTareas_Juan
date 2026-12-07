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
            background: "#181c2e",
            color: "#f8f9fa",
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
                <li class="d-flex justify-content-between align-items-center gap-2 py-2 border-bottom border-secondary border-opacity-25">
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
        checklistItemsContainer.innerHTML = `<li class="list-group-item bg-transparent text-light small px-0">Sin elementos en el checklist todavia.</li>`;
        return;
    }

    checklistItemsContainer.innerHTML = checklist
        .map((item) => {
            const checkedAttr = item.completed ? "checked" : "";
            const textClass = item.completed ? "text-decoration-line-through text-secondary" : "text-light";

            return `
                <li class="list-group-item bg-transparent border-secondary d-flex justify-content-between align-items-center gap-2 px-0" data-checklist-id="${item.id}">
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

// Restaura las tareas guardadas en localStorage y pinta la interfaz al cargar
taskManager.load();
taskManager.render();
renderTodayTasks();

// Escucha el evento submit del formulario para registrar, guardar y pintar la tarea
if (taskForm) {
    taskForm.addEventListener("submit", (event) => {
        event.preventDefault();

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

            const dueDateLabel = taskManager.buildDueDateLabel(
                taskData.startDate,
                effectiveEndDate
            );

            taskManager.addTask(
                taskData.name,
                taskData.description,
                dueDateLabel,
                "PORHACER",
                taskData.startDate,
                effectiveEndDate
            );

            taskManager.save();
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
            taskManager.toggleTaskStatus(taskId);

            taskManager.save();
            taskManager.render();
            renderTodayTasks();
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
                    background: "#181c2e",
                    color: "#f8f9fa",
                    confirmButtonColor: "#dc3545",
                    cancelButtonColor: "#495057"
                });
                confirmed = result.isConfirmed;
            } else {
                confirmed = confirm(`¿Seguro que deseas eliminar ${taskLabel}?`);
            }

            if (!confirmed) return;

            taskManager.deleteTask(taskId);
            taskManager.save();

            taskManager.render();
            renderTodayTasks();
        }
    });
}

// Activa el checklist opcional para la tarea abierta
if (enableChecklistBtn) {
    enableChecklistBtn.addEventListener("click", () => {
        if (activeDetailTaskId === null) return;
        const updated = taskManager.setTaskChecklistEnabled(activeDetailTaskId, true);
        if (updated) {
            taskManager.save();
            taskManager.render();
            renderTaskChecklist(taskManager.getTaskById(activeDetailTaskId));
            if (newChecklistItemInput) newChecklistItemInput.focus();
        }
    });
}

// Quita el checklist opcional de la tarea abierta
if (removeChecklistBtn) {
    removeChecklistBtn.addEventListener("click", () => {
        if (activeDetailTaskId === null) return;
        const updated = taskManager.setTaskChecklistEnabled(activeDetailTaskId, false);
        if (updated) {
            taskManager.save();
            taskManager.render();
            renderTaskChecklist(taskManager.getTaskById(activeDetailTaskId));
        }
    });
}

// Guarda cambios de titulo, descripcion y estado desde el modal de detalles
if (saveTaskDetailsBtn) {
    saveTaskDetailsBtn.addEventListener("click", () => {
        if (activeDetailTaskId === null) return;

        const updatedName = detailTaskNameInput ? detailTaskNameInput.value.trim() : "";
        const updatedDescription = detailTaskDescriptionInput ? detailTaskDescriptionInput.value.trim() : "";
        const updatedStatus = detailTaskStatusSelect ? detailTaskStatusSelect.value : "PORHACER";

        if (!updatedName) {
            showSwalAlert("Titulo requerido", "El titulo de la tarea no puede quedar vacio.");
            return;
        }

        const saved = taskManager.updateTaskDetails(activeDetailTaskId, {
            name: updatedName,
            description: updatedDescription,
            status: updatedStatus
        });

        if (saved) {
            taskManager.save();
            taskManager.render();
            renderTodayTasks();
            showSwalAlert("Cambios guardados", "Los detalles de la tarea se actualizaron.", "success");
        }
    });
}

// Agrega un nuevo elemento al checklist desde el modal
if (addChecklistItemForm) {
    addChecklistItemForm.addEventListener("submit", (event) => {
        event.preventDefault();
        if (activeDetailTaskId === null || !newChecklistItemInput) return;

        const text = newChecklistItemInput.value.trim();
        if (!text) return;

        const added = taskManager.addChecklistItem(activeDetailTaskId, text);
        if (added) {
            taskManager.save();
            taskManager.render();
            newChecklistItemInput.value = "";
            renderTaskChecklist(taskManager.getTaskById(activeDetailTaskId));
        }
    });
}

// Marca o elimina elementos del checklist dentro del modal
if (checklistItemsContainer) {
    checklistItemsContainer.addEventListener("change", (event) => {
        const toggleInput = event.target.closest(".checklist-toggle");
        if (!toggleInput || activeDetailTaskId === null) return;

        const row = toggleInput.closest("[data-checklist-id]");
        if (!row) return;

        const itemId = Number(row.dataset.checklistId);
        taskManager.toggleChecklistItem(activeDetailTaskId, itemId);
        taskManager.save();
        taskManager.render();
        renderTaskChecklist(taskManager.getTaskById(activeDetailTaskId));
    });

    checklistItemsContainer.addEventListener("click", (event) => {
        const deleteBtn = event.target.closest(".checklist-delete");
        if (!deleteBtn || activeDetailTaskId === null) return;

        const row = deleteBtn.closest("[data-checklist-id]");
        if (!row) return;

        const itemId = Number(row.dataset.checklistId);
        taskManager.deleteChecklistItem(activeDetailTaskId, itemId);
        taskManager.save();
        taskManager.render();
        renderTaskChecklist(taskManager.getTaskById(activeDetailTaskId));
    });
}

// Sincroniza el interruptor visual sol / luna con el atributo de tema y clase del body
const themeToggleSwitch = document.querySelector("#themeToggleSwitch");
const themeSwitchIcon = document.querySelector("#themeSwitchIcon");
const themeSwitchText = document.querySelector("#themeSwitchText");

function applyThemeState(isDark) {
    document.body.setAttribute("data-bs-theme", isDark ? "dark" : "light");
    document.body.classList.toggle("light-mode", !isDark);

    if (themeSwitchIcon) {
        themeSwitchIcon.className = isDark ? "bi bi-moon-stars-fill" : "bi bi-sun-fill";
    }
    if (themeSwitchText) {
        themeSwitchText.textContent = isDark ? "Modo Oscuro" : "Modo Claro";
    }
}

if (themeToggleSwitch) {
    applyThemeState(themeToggleSwitch.checked);
    themeToggleSwitch.addEventListener("change", () => {
        applyThemeState(themeToggleSwitch.checked);
    });
}
// Instancia principal de TaskManager para gestionar las tareas
const taskManager = new TaskManager();

// Referencias a elementos del formulario, alertas y contenedores en el DOM
const taskForm = document.querySelector("#taskForm");
const alertError = document.querySelector("#alertError");
const todayTasksList = document.querySelector("#todayTasksList");
const tasksContainer = document.querySelector("#tasksContainer");

const newTaskNameInput = document.querySelector("#newTaskNameInput");
const newTaskDescriptionInput = document.querySelector("#newTaskDescriptionInput");
const newTaskStartDateInput = document.querySelector("#newTaskStartDateInput"); // Campo principal de fecha
const newTaskEndDateInput = document.querySelector("#newTaskEndDateInput");     // Campo opcional de fin de rango
const toggleRangeBtn = document.querySelector("#toggleRangeBtn");
const endDateWrapper = document.querySelector("#endDateWrapper");

// Devuelve la fecha local de hoy en formato YYYY-MM-DD para comparaciones exactas
function getTodayDateStr() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

// Configura el atributo min de los inputs de fecha para evitar elegir días pasados en el selector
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

// Función unificada para mostrar alertas (campos vacíos, fechas y duplicados) con el mismo estilo SweetAlert2
function showSwalAlert(title, text, icon = "warning") {
    if (typeof Swal !== "undefined") {
        Swal.fire({
            icon: icon,
            title: title,
            text: text,
            confirmButtonText: "Entendido",
            background: "#13151f",
            color: "#f8f9fa",
            confirmButtonColor: "#dc3545"
        });
    } else {
        alert(text);
    }
}

// Revisa si dos rangos de fechas (YYYY-MM-DD) comparten al menos un día
function doDateRangesOverlap(startA, endA, startB, endB) {
    const effectiveStartA = startA;
    const effectiveEndA = endA || startA;
    const effectiveStartB = startB;
    const effectiveEndB = endB || startB;

    return effectiveStartA <= effectiveEndB && effectiveEndA >= effectiveStartB;
}

// Comprueba si ya existe una tarea con el mismo nombre en días que se cruzan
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

// Si el usuario activa o desactiva el modo de rango de fechas, muestra u oculta el campo "hasta"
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

// Mantiene sincronizado el mínimo de fecha fin cuando cambia la fecha principal
if (newTaskStartDateInput) {
    newTaskStartDateInput.addEventListener("change", () => {
        syncDateInputsMin();
    });
}

// Valida campos obligatorios, fechas y duplicados con el mismo nombre en días que se cruzan
function validFormFieldInput(data) {
    const todayStr = getTodayDateStr();

    console.log("name: " + data.name);
    console.log("description: " + data.description);
    console.log("Fecha:", data.startDate);
    console.log("Fecha Fin (rango):", data.endDate);

    // Título, descripción y fecha son obligatorios; muestra el mismo modal SweetAlert2
    if (
        data.name.trim() === "" ||
        data.description.trim() === "" ||
        data.startDate.trim() === ""
    ) {
        showSwalAlert(
            "Campos incompletos",
            "Completa todos los campos requeridos."
        );
        return false; // Hay campos vacíos
    }

    // Bloquea fecha inicial anterior a hoy usando el mismo modal SweetAlert2
    if (data.startDate < todayStr) {
        showSwalAlert(
            "Fecha no válida",
            "No puedes seleccionar una fecha anterior a la fecha actual."
        );
        return false;
    }

    // Si se eligió rango, valida que la fecha final no sea anterior a hoy ni menor a la fecha inicial
    if (data.endDate.trim() !== "") {
        // Modal SweetAlert2 si la fecha final del rango es anterior a hoy
        if (data.endDate < todayStr) {
            showSwalAlert(
                "Rango de fechas no válido",
                "La fecha final del rango no puede ser anterior a la fecha actual."
            );
            return false;
        }
        // Modal SweetAlert2 si la fecha final es menor que la fecha inicial
        if (data.endDate < data.startDate) {
            showSwalAlert(
                "Rango de fechas invertido",
                "La fecha final no puede ser anterior a la fecha inicial."
            );
            return false;
        }
    }

    // Bloquea si ya existe una tarea con el mismo nombre en días que se solapan
    const effectiveEndDate =
        data.endDate.trim() !== "" ? data.endDate : data.startDate;

    if (hasDuplicateTaskInDateRange(data.name, data.startDate, effectiveEndDate)) {
        showSwalAlert(
            "Tarea duplicada",
            "Ya existe una tarea con ese nombre en una fecha que coincide con la seleccionada."
        );
        return false;
    }

    return true; // Todo bien
}

// Verifica si la fecha de hoy (YYYY-MM-DD) coincide o queda dentro del rango de la tarea
function isTaskForToday(task, todayStr) {
    if (task.startDate && task.endDate) {
        return task.startDate <= todayStr && todayStr <= task.endDate;
    }
    return task.dueDate === todayStr;
}

// Filtra las tareas pendientes de hoy (no completadas) y las pinta en MIS TAREAS HOY
function renderTodayTasks() {
    if (!todayTasksList) return;

    const todayStr = getTodayDateStr();

    // Solo se muestran en MIS TAREAS HOY las tareas del día que siguen en 'PORHACER'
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

// [Sprint 3 - Tarea 8] Restaura las tareas guardadas en localStorage y pinta la interfaz al cargar la página
taskManager.load();
taskManager.render();
renderTodayTasks();
console.log("Tareas cargadas desde localStorage:", taskManager.tasks);

// Escuchar el evento submit del formulario para registrar, guardar y pintar la tarea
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
            // Mantiene oculto el banner rojo #alertError ya que la alerta ahora sale por SweetAlert2
            if (alertError) {
                alertError.classList.add("d-none");
            }
            console.warn("Validación fallida: Campos incompletos, fecha inválida o tarea duplicada.");
        } else {
            if (alertError) {
                alertError.classList.add("d-none");
            }

            // Si no se eligió rango, la fecha final es igual a la fecha principal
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

            // [Sprint 3 - Tarea 8] Persiste las tareas y el contador actualizado en localStorage
            taskManager.save();

            console.log("Tareas registradas y guardadas:", taskManager.tasks);

            taskManager.render();
            renderTodayTasks();

            // Reinicia el formulario y vuelve a ocultar el campo de rango si estaba abierto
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

// [Sprint 3 - Tarea 7] Delegación de eventos en #tasksContainer para alternar estado completado o eliminar tareas
if (tasksContainer) {
    tasksContainer.addEventListener("click", async (event) => {
        // 1. Botón de marcar o desmarcar tarea completada
        const toggleButton = event.target.closest(".btn-toggle-complete");
        if (toggleButton) {
            const card = toggleButton.closest("[data-task-id]");
            if (!card) return;

            const taskId = Number(card.dataset.taskId);
            const targetTask = taskManager.getTaskById(taskId);
            const isCompleted = taskManager.toggleTaskStatus(taskId);

            // [Sprint 3 - Tarea 8] Guarda el nuevo estado y actualiza las vistas
            taskManager.save();
            taskManager.render();
            renderTodayTasks();

            console.log(
                targetTask
                    ? `Tarea ${taskId} (${targetTask.name}) actualizada a ${targetTask.status} (completada: ${isCompleted}).`
                    : `Tarea ${taskId} procesada.`
            );
            return;
        }

        // 2. Botón circular de eliminar tarea (.delete-button) con aviso de confirmación
        const deleteButton = event.target.closest(".delete-button");
        if (deleteButton) {
            const parentTask = deleteButton.closest("[data-task-id]");
            if (!parentTask) return;

            const taskId = Number(parentTask.dataset.taskId);
            const taskFound = taskManager.getTaskById(taskId);
            const taskLabel = taskFound ? `"${taskFound.name}"` : `la Tarea ${taskId}`;

            // Reemplaza confirm() nativo por un modal de confirmación con SweetAlert2
            let confirmed = false;
            if (typeof Swal !== "undefined") {
                const result = await Swal.fire({
                    icon: "warning",
                    title: "¿Eliminar tarea?",
                    text: `¿Seguro que deseas eliminar ${taskLabel}?`,
                    showCancelButton: true,
                    confirmButtonText: "Sí, eliminar",
                    cancelButtonText: "Cancelar",
                    background: "#13151f",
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

            // Muestra en consola el arreglo actualizado tras eliminar sin requerir recarga
            console.log("Tareas restantes tras eliminar:", taskManager.tasks);

            taskManager.render();
            renderTodayTasks();
        }
    });
}
// Instancia principal que guarda y maneja las tareas
const taskManager = new TaskManager();

// ===== REFERENCIAS AL HTML =====

// Barra lateral, encabezado y tablero
const board = document.querySelector("#board");
const sidebarEl = document.querySelector("#sidebar");
const filterList = document.querySelector("#filterList");
const weekProgressText = document.querySelector("#weekProgressText");
const weekProgressBar = document.querySelector("#weekProgressBar");
const filterLabel = document.querySelector("#filterLabel");
const mainTitle = document.querySelector("#mainTitle");
const headerChips = document.querySelector("#headerChips");
const layoutButtons = document.querySelectorAll("[data-layout]");
const themeButtons = document.querySelectorAll("[data-theme-value]");

// Mini calendario
const miniCal = document.querySelector("#miniCal");
const calendarMonthLabel = document.querySelector("#calendarMonthLabel");
const calendarGrid = document.querySelector("#calendarGrid");

// Modal Nueva tarea
const newTaskModalEl = document.querySelector("#newTaskModal");
const newTaskModal = bootstrap.Modal.getOrCreateInstance(newTaskModalEl);
const taskForm = document.querySelector("#taskForm");
const addTaskButton = taskForm.querySelector(".btn-add-task");
const newTaskNameInput = document.querySelector("#newTaskNameInput");
const newTaskDescriptionInput = document.querySelector("#newTaskDescriptionInput");
const newTaskStartDateInput = document.querySelector("#newTaskStartDateInput");
const newTaskEndDateInput = document.querySelector("#newTaskEndDateInput");
const toggleRangeBtn = document.querySelector("#toggleRangeBtn");
const endDateWrapper = document.querySelector("#endDateWrapper");

// Modal Detalle y su checklist
const taskDetailModalEl = document.querySelector("#taskDetailModal");
const taskDetailModal = bootstrap.Modal.getOrCreateInstance(taskDetailModalEl);
const detailTaskNumberBadge = document.querySelector("#detailTaskNumberBadge");
const detailTaskNameInput = document.querySelector("#detailTaskNameInput");
const detailStatusToggle = document.querySelector("#detailStatusToggle");
const detailTaskStartInput = document.querySelector("#detailTaskStartInput");
const detailTaskEndInput = document.querySelector("#detailTaskEndInput");
const detailTaskDescriptionInput = document.querySelector("#detailTaskDescriptionInput");
const saveTaskDetailsBtn = document.querySelector("#saveTaskDetailsBtn");
const deleteTaskBtn = document.querySelector("#deleteTaskBtn");
const enableChecklistBtn = document.querySelector("#enableChecklistBtn");
const removeChecklistBtn = document.querySelector("#removeChecklistBtn");
const checklistSection = document.querySelector("#checklistSection");
const checklistProgressText = document.querySelector("#checklistProgressText");
const checklistProgressBar = document.querySelector("#checklistProgressBar");
const checklistItemsContainer = document.querySelector("#checklistItemsContainer");
const addChecklistItemForm = document.querySelector("#addChecklistItemForm");
const newChecklistItemInput = document.querySelector("#newChecklistItemInput");

// Id de la tarea abierta en el modal de detalle (null si no hay ninguna)
let activeDetailTaskId = null;

// Banderas que evitan crear tareas mientras se cargan o se envian (doble clic)
let isLoadingTasks = false;
let isSubmittingTask = false;

// ===== AYUDANTES GENERALES =====

// Fecha de hoy en texto YYYY-MM-DD
function getTodayDateStr() {
    return taskManager.toDateStr(new Date());
}

// Si no hay fecha final, la tarea termina el mismo dia que empieza
function getEffectiveEnd(startDate, endDate) {
    return endDate && endDate.trim() !== "" ? endDate : startDate;
}

// Marca como activo el boton que cumpla la condicion y apaga los demas
function markActiveButtons(buttons, isActive) {
    buttons.forEach((button) => {
        const active = isActive(button);
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
    });
}

// Categoria marcada en un grupo de pildoras (por el name de los radios)
function getCheckedTag(groupName) {
    const checked = document.querySelector(`input[name="${groupName}"]:checked`);
    return checked ? checked.value : "Personal";
}

// Marca la pildora de la categoria indicada
function setCheckedTag(groupName, tag) {
    document.querySelectorAll(`input[name="${groupName}"]`).forEach((input) => {
        input.checked = input.value === tag;
    });
}

// Devuelve 1 pendiente o 5 pendientes segun el numero
function plural(count, singular, pluralWord) {
    return `${count} ${count === 1 ? singular : pluralWord}`;
}

// ===== AVISOS (SweetAlert2) =====

// Alerta con boton Entendido para errores y validaciones
function showSwalAlert(title, text, icon = "warning") {
    if (typeof Swal === "undefined") return alert(text);
    Swal.fire({ icon, title, text, confirmButtonText: "Entendido", confirmButtonColor: "#dc3545" });
}

// Aviso pequeno abajo a la derecha que se cierra solo
function showToast(title, icon = "success") {
    if (typeof Swal === "undefined") return;
    Swal.fire({ toast: true, position: "bottom-end", icon, title, showConfirmButton: false, timer: 2500, timerProgressBar: true });
}

// Mensaje de error segun lo que respondio el servidor
function showServerError(error) {
    console.error(error);
    if (error && error.status === 400) {
        showSwalAlert("Datos no válidos", "El servidor rechazó los datos de la tarea.", "error");
    } else if (error && error.status === 404) {
        showSwalAlert("Tarea no encontrada", "La tarea ya no existe en el servidor. Recarga la página.", "error");
    } else {
        showSwalAlert("Error de conexión", "No se pudo comunicar con el servidor. Verifica que el backend esté encendido e intenta de nuevo.", "error");
    }
}

// ===== VALIDACIONES =====

// Dice si ya hay otra tarea con el mismo nombre en dias que se cruzan (ignoreId sirve al editar)
function hasDuplicateTaskInDateRange(name, startDate, endDate, ignoreId = null) {
    const normalizedName = name.trim().toLowerCase();
    return taskManager.tasks.some((task) =>
        task.id !== ignoreId &&
        (task.name || "").trim().toLowerCase() === normalizedName &&
        taskManager.overlapsRange(task, startDate, getEffectiveEnd(startDate, endDate))
    );
}

// Valida el formulario de Nueva tarea: campos llenos, fechas y duplicados
function validFormFieldInput(data) {
    const todayStr = getTodayDateStr();
    const hasEnd = data.endDate.trim() !== "";

    if (data.name.trim() === "" || data.description.trim() === "" || data.startDate.trim() === "") {
        showSwalAlert("Campos incompletos", "Completa todos los campos requeridos.");
        return false;
    }
    if (data.startDate < todayStr) {
        showSwalAlert("Fecha no válida", "No puedes seleccionar una fecha anterior a la fecha actual.");
        return false;
    }
    if (hasEnd && data.endDate < todayStr) {
        showSwalAlert("Rango de fechas no válido", "La fecha final del rango no puede ser anterior a la fecha actual.");
        return false;
    }
    if (hasEnd && data.endDate < data.startDate) {
        showSwalAlert("Rango de fechas invertido", "La fecha final no puede ser anterior a la fecha inicial.");
        return false;
    }
    if (hasDuplicateTaskInDateRange(data.name, data.startDate, data.endDate)) {
        showSwalAlert("Tarea duplicada", "Ya existe una tarea con ese nombre en una fecha que coincide con la seleccionada.");
        return false;
    }
    return true;
}

// Valida el modal de detalle: titulo, descripcion, fechas y que no choque con otra tarea
function validDetailInput(taskId, data) {
    if (!data.name) {
        showSwalAlert("Título requerido", "El título de la tarea no puede quedar vacío.");
        return false;
    }
    if (!data.description) {
        showSwalAlert("Descripción requerida", "La descripción de la tarea no puede quedar vacía.");
        return false;
    }
    if (!data.startDate) {
        showSwalAlert("Fecha requerida", "La tarea necesita una fecha de inicio (Desde).");
        return false;
    }
    if (data.endDate < data.startDate) {
        showSwalAlert("Rango de fechas invertido", "La fecha Hasta no puede ser anterior a la fecha Desde.");
        return false;
    }
    if (hasDuplicateTaskInDateRange(data.name, data.startDate, data.endDate, taskId)) {
        showSwalAlert("Tarea duplicada", "Ya existe otra tarea con ese nombre en una fecha que coincide con la seleccionada.");
        return false;
    }
    return true;
}

// ===== FORMULARIO NUEVA TAREA: fechas y rango =====

// Pone el minimo de las fechas para no elegir dias pasados
function syncDateInputsMin() {
    const todayStr = getTodayDateStr();
    newTaskStartDateInput.min = todayStr;
    newTaskEndDateInput.min = newTaskStartDateInput.value || todayStr;
}

// Muestra el texto del boton de rango segun si el rango esta abierto o cerrado
function setRangeButton(isOpen) {
    toggleRangeBtn.innerHTML = isOpen
        ? `<i class="bi bi-x-circle"></i> Quitar rango de fechas`
        : `<i class="bi bi-calendar-range"></i> Elegir rango de fechas`;
}

// Cierra el rango de fechas y borra la fecha final
function closeRangePicker() {
    endDateWrapper.classList.add("d-none");
    newTaskEndDateInput.value = "";
    setRangeButton(false);
}

// Abre o cierra el campo Hasta la fecha
toggleRangeBtn.addEventListener("click", () => {
    if (endDateWrapper.classList.contains("d-none")) {
        endDateWrapper.classList.remove("d-none");
        syncDateInputsMin();
        setRangeButton(true);
    } else {
        closeRangePicker();
    }
});

// Al cambiar la fecha principal se actualiza el minimo de la fecha final
newTaskStartDateInput.addEventListener("change", syncDateInputsMin);

// Abre Nueva tarea con la fecha de la columna puesta y sin rango
function openNewTaskModalWithDate(dateStr) {
    if (dateStr) {
        newTaskStartDateInput.value = dateStr;
        closeRangePicker();
        syncDateInputsMin();
    }
    newTaskModal.show();
}

// Al abrirse Nueva tarea el cursor queda listo en el titulo
newTaskModalEl.addEventListener("shown.bs.modal", () => newTaskNameInput.focus());

// Valida, crea la tarea con POST y cierra el modal; si falla no se borra lo escrito
taskForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isSubmittingTask || isLoadingTasks) return;

    const taskData = {
        name: newTaskNameInput.value,
        description: newTaskDescriptionInput.value,
        startDate: newTaskStartDateInput.value,
        endDate: newTaskEndDateInput.value
    };
    if (!validFormFieldInput(taskData)) return;

    isSubmittingTask = true;
    try {
        await taskManager.addTask(
            taskData.name,
            taskData.description,
            taskData.startDate,
            getEffectiveEnd(taskData.startDate, taskData.endDate),
            getCheckedTag("newTaskTag")
        );
    } catch (error) {
        showServerError(error);
        return;
    } finally {
        isSubmittingTask = false;
    }

    renderApp();
    taskForm.reset();
    closeRangePicker();
    syncDateInputsMin();
    newTaskModal.hide();
});

// ===== ESTADO DE LA PANTALLA =====
// view: filtro activo | selectedDay: dia del calendario | calendarMonth: mes visible
// layout: tablero o lista | expandedColumns: columnas donde se pulso Ver N mas

const LAYOUT_STORAGE_KEY = "layout";
const THEME_STORAGE_KEY = "theme";

// Lee el modo de vista guardado; si no hay uno valido usa tablero
function readSavedLayout() {
    try {
        return localStorage.getItem(LAYOUT_STORAGE_KEY) === "lista" ? "lista" : "tablero";
    } catch (error) {
        return "tablero";
    }
}

const uiState = {
    view: "semana",
    selectedDay: null,
    calendarMonth: getTodayDateStr().slice(0, 7),
    layout: readSavedLayout(),
    expandedColumns: []
};

// Nombres para los titulos largos, por ejemplo Sabado, 12 de diciembre
const DAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MONTH_NAMES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// Texto pequeno encima del titulo segun el filtro
const VIEW_LABELS = { hoy: "Hoy", semana: "Esta semana", todas: "Todas", completadas: "Completadas", dia: "Día" };

// Cuantas tareas se ven por columna antes del boton Ver N mas
const COLUMN_TASK_LIMIT = 5;

// ===== PINTAR LA PANTALLA =====

// Arma Sabado, 12 de diciembre a partir de 2026-12-12
function formatLongDay(dateStr) {
    const date = taskManager.parseDate(dateStr);
    return `${DAY_NAMES[date.getDay()]}, ${date.getDate()} de ${MONTH_NAMES[date.getMonth()]}`;
}

// Arma Semana del 7 al 13 de diciembre (con los dos meses si la semana cambia de mes)
function formatWeekTitle(week) {
    const start = taskManager.parseDate(week.start);
    const end = taskManager.parseDate(week.end);
    const startMonth = start.getMonth() === end.getMonth() ? "" : ` de ${MONTH_NAMES[start.getMonth()]}`;
    return `Semana del ${start.getDate()}${startMonth} al ${end.getDate()} de ${MONTH_NAMES[end.getMonth()]}`;
}

// Titulo grande segun el filtro (el CSS lo pone en mayusculas)
function buildViewTitle(todayStr, week) {
    if (uiState.view === "hoy") return formatLongDay(todayStr);
    if (uiState.view === "todas") return "Todas las tareas";
    if (uiState.view === "completadas") return "Tareas completadas";
    if (uiState.view === "dia" && uiState.selectedDay) return formatLongDay(uiState.selectedDay);
    return formatWeekTitle(week);
}

// Barra lateral: conteos de filtros, filtro activo y progreso semanal
function renderSidebar(todayStr, week) {
    const counts = taskManager.getCounts(todayStr, week.start, week.end);
    document.querySelectorAll("[data-count]").forEach((element) => {
        element.textContent = counts[element.dataset.count] ?? 0;
    });
    markActiveButtons(filterList.querySelectorAll('[data-action="filter"]'), (button) => button.dataset.view === uiState.view);

    const progress = taskManager.getWeekProgress(week.start, week.end);
    const percent = taskManager.getPercent(progress.done, progress.total);
    weekProgressText.textContent = `${progress.done} de ${progress.total}`;
    weekProgressBar.style.width = `${percent}%`;
    weekProgressBar.closest(".progress").setAttribute("aria-valuenow", String(percent));
}

// Encabezado: filtro, titulo y chips con los conteos de lo que se ve
function renderHeader(columns, todayStr, week) {
    filterLabel.textContent = `Filtro: ${VIEW_LABELS[uiState.view] || ""}`;
    mainTitle.textContent = buildViewTitle(todayStr, week);

    const visibleTasks = columns.flatMap((column) => column.tasks);
    const pendingCount = visibleTasks.filter((task) => !taskManager.isCompleted(task)).length;
    const checklistCount = visibleTasks.filter((task) => task.hasChecklist).length;
    const overdueCount = visibleTasks.filter((task) => taskManager.isOverdue(task, todayStr)).length;

    const chips = [
        `<span class="chip">${plural(pendingCount, "pendiente", "pendientes")}</span>`,
        `<span class="chip">${plural(visibleTasks.length - pendingCount, "completada", "completadas")}</span>`,
        `<span class="chip">${checklistCount} con checklist</span>`
    ];
    // El chip rojo de atrasadas solo sale si hay alguna
    if (overdueCount > 0) chips.push(`<span class="chip chip-danger">${plural(overdueCount, "atrasada", "atrasadas")}</span>`);
    headerChips.innerHTML = chips.join("");
}

// Dias sombreados del calendario: la semana en Esta semana, solo hoy en Hoy
function isDayInFilterRange(dateStr, todayStr, week) {
    if (uiState.view === "semana") return week.start <= dateStr && dateStr <= week.end;
    if (uiState.view === "hoy") return dateStr === todayStr;
    return false;
}

// Mini calendario: cada dia con su punto (pendientes, solo completadas o libre)
function renderCalendar(todayStr, week) {
    const [year, month] = uiState.calendarMonth.split("-").map(Number);
    const monthName = MONTH_NAMES[month - 1];
    calendarMonthLabel.textContent = `${monthName.charAt(0).toUpperCase()}${monthName.slice(1)} ${year}`;

    calendarGrid.innerHTML = taskManager.getMonthGridDates(uiState.calendarMonth).map((dateStr) => {
        const date = taskManager.parseDate(dateStr);
        const counts = taskManager.getDayTaskCounts(dateStr);
        const total = counts.pending + counts.completed;
        const isSelected = uiState.view === "dia" && uiState.selectedDay === dateStr;

        const classes = ["cal-day"];
        if (!dateStr.startsWith(uiState.calendarMonth)) classes.push("is-other-month");
        if (isDayInFilterRange(dateStr, todayStr, week)) classes.push("in-range");
        if (dateStr === todayStr) classes.push("is-today");
        if (isSelected) classes.push("is-selected");

        let dotClass = "cal-dot is-empty";
        if (counts.pending > 0) dotClass = "cal-dot";
        else if (counts.completed > 0) dotClass = "cal-dot is-done";

        // Texto para lectores de pantalla, por ejemplo 12 de diciembre, 2 tareas
        const label = `${date.getDate()} de ${MONTH_NAMES[date.getMonth()]}, ${total === 0 ? "sin tareas" : plural(total, "tarea", "tareas")}`;
        const todayAttr = dateStr === todayStr ? ' aria-current="date"' : "";

        return `<button type="button" class="${classes.join(" ")}" data-action="pick-day" data-date="${dateStr}" aria-label="${label}" aria-pressed="${isSelected}"${todayAttr}><span>${date.getDate()}</span><span class="${dotClass}"></span></button>`;
    }).join("");
}

// Tablero: columnas con tarjetas (Tablero) o filas (Lista), Ver N mas y Anadir aqui
function renderBoard(columns, todayStr) {
    const isList = uiState.layout === "lista";
    board.style.setProperty("--columns", String(columns.length));
    board.classList.toggle("is-list", isList);
    board.classList.toggle("is-single", !isList && columns.length === 1);

    board.innerHTML = columns.map((column) => {
        const isExpanded = uiState.expandedColumns.includes(column.key);
        const visibleTasks = isExpanded ? column.tasks : column.tasks.slice(0, COLUMN_TASK_LIMIT);
        const hiddenCount = column.tasks.length - visibleTasks.length;

        const cardsHtml = column.tasks.length > 0
            ? visibleTasks.map((task) => isList ? taskManager.createTaskRowHtml(task, todayStr) : taskManager.createTaskHtml(task, todayStr)).join("")
            : `<p class="column-empty">${column.emptyText}</p>`;

        let moreHtml = "";
        if (hiddenCount > 0) {
            moreHtml = `<button type="button" class="show-more" data-action="expand" data-column="${column.key}">Ver ${hiddenCount} más</button>`;
        } else if (isExpanded && column.tasks.length > COLUMN_TASK_LIMIT) {
            moreHtml = `<button type="button" class="show-more" data-action="collapse" data-column="${column.key}">Ver menos</button>`;
        }

        const addHereHtml = column.addDate
            ? `<button type="button" class="add-here" data-action="add-here" data-date="${column.addDate}">+ Añadir aquí</button>`
            : "";

        return `
            <div class="board-column" data-column="${column.key}">
                <div class="column-header">
                    <span class="column-dot" style="--dot: var(${column.dotVar});"></span>
                    <h2 class="column-title">${column.title}</h2>
                    <span class="column-count">${column.tasks.length}</span>
                </div>
                <div class="column-body">${cardsHtml}${moreHtml}</div>
                ${addHereHtml}
            </div>
        `;
    }).join("");
}

// Pinta toda la pantalla; se llama despues de cada cambio
function renderApp() {
    const todayStr = getTodayDateStr();
    const week = taskManager.getWeekRange(todayStr);
    const columns = taskManager.getColumns(uiState.view, todayStr, uiState.selectedDay);

    renderSidebar(todayStr, week);
    renderCalendar(todayStr, week);
    renderHeader(columns, todayStr, week);
    markActiveButtons(layoutButtons, (button) => button.dataset.layout === uiState.layout);
    renderBoard(columns, todayStr);
}

// Vuelve a pintar la pantalla y el checklist si el detalle muestra esa tarea
function refreshTaskViews(taskId) {
    renderApp();
    if (activeDetailTaskId === taskId) renderTaskChecklist(taskManager.getTaskById(taskId));
}

// ===== CARGA INICIAL =====

// Trae las tareas con GET; Render gratis puede tardar cerca de un minuto en despertar
async function initApp() {
    isLoadingTasks = true;
    addTaskButton.disabled = true;
    renderApp();
    board.innerHTML = `
        <div class="board-loading">
            <span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
            Cargando tareas... la primera carga puede tardar hasta un minuto.
        </div>`;

    try {
        await taskManager.load();
    } catch (error) {
        console.error("No se pudieron cargar las tareas:", error);
        showSwalAlert("Sin conexión con el servidor", "No se pudieron cargar las tareas. Verifica tu conexión e intenta recargar la página en unos segundos.", "error");
    } finally {
        isLoadingTasks = false;
        addTaskButton.disabled = false;
    }
    renderApp();
}

syncDateInputsMin();
initApp();

// ===== EVENTOS DEL TABLERO, FILTROS Y CALENDARIO =====

// Un solo listener para el tablero: cada boton dice que hacer con data-action
board.addEventListener("click", async (event) => {
    const actionElement = event.target.closest("[data-action]");
    if (!actionElement || !board.contains(actionElement)) return;
    const action = actionElement.dataset.action;

    if (action === "add-here") return openNewTaskModalWithDate(actionElement.dataset.date);

    // Ver N mas o Ver menos: se recuerda que columnas estan abiertas
    if (action === "expand" || action === "collapse") {
        const key = actionElement.dataset.column;
        uiState.expandedColumns = uiState.expandedColumns.filter((item) => item !== key);
        if (action === "expand") uiState.expandedColumns.push(key);
        return renderApp();
    }

    const card = actionElement.closest("[data-task-id]");
    if (!card) return;
    const taskId = Number(card.dataset.taskId);

    if (action === "open") return openTaskDetailModal(taskId);

    // Completar o reabrir: la tarjeta se mueve sola de columna y el aviso sale si se guardo
    if (action === "toggle") {
        let changed = false;
        try {
            changed = await taskManager.toggleTaskStatus(taskId);
        } catch (error) {
            showServerError(error);
        }
        refreshTaskViews(taskId);
        if (changed) {
            const isDone = taskManager.isCompleted(taskManager.getTaskById(taskId));
            showToast(isDone ? "Tarea completada" : "Tarea reabierta", isDone ? "success" : "info");
        }
    }
});

// En celular y tablet cierra el panel lateral para ver el resultado
function closeSidebarIfOpen() {
    const offcanvas = bootstrap.Offcanvas.getInstance(sidebarEl);
    if (offcanvas) offcanvas.hide();
}

// Cambia de filtro y vuelve al mes actual con las columnas recogidas
filterList.addEventListener("click", (event) => {
    const button = event.target.closest('[data-action="filter"]');
    if (!button) return;

    uiState.view = button.dataset.view;
    uiState.selectedDay = null;
    uiState.calendarMonth = getTodayDateStr().slice(0, 7);
    uiState.expandedColumns = [];
    renderApp();
    closeSidebarIfOpen();
});

// Calendario: las flechas cambian de mes y un dia muestra sus tareas
miniCal.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button || !miniCal.contains(button)) return;
    const action = button.dataset.action;

    if (action === "cal-prev" || action === "cal-next") {
        uiState.calendarMonth = taskManager.shiftMonth(uiState.calendarMonth, action === "cal-next" ? 1 : -1);
        return renderApp();
    }

    if (action === "pick-day") {
        uiState.view = "dia";
        uiState.selectedDay = button.dataset.date;
        uiState.calendarMonth = button.dataset.date.slice(0, 7);
        uiState.expandedColumns = [];
        renderApp();
        closeSidebarIfOpen();
    }
});

// Tablero o Lista: se guarda en localStorage para mantenerlo al recargar
layoutButtons.forEach((button) => {
    button.addEventListener("click", () => {
        const layout = button.dataset.layout === "lista" ? "lista" : "tablero";
        if (layout === uiState.layout) return;
        uiState.layout = layout;
        try {
            localStorage.setItem(LAYOUT_STORAGE_KEY, layout);
        } catch (error) {
            console.error("No se pudo guardar el modo de vista:", error);
        }
        renderApp();
    });
});

// ===== MODAL DETALLE =====

// Marca el boton del estado indicado (Por hacer o Completada)
function setDetailStatus(status) {
    markActiveButtons(detailStatusToggle.querySelectorAll("[data-status]"), (button) => button.dataset.status === status);
}

// Lee el estado marcado en el detalle
function getDetailStatus() {
    const active = detailStatusToggle.querySelector("[data-status].is-active");
    return active ? active.dataset.status : "PORHACER";
}

// Ajusta la altura del titulo a su texto para que un titulo largo se lea completo
function autoSizeDetailTitle() {
    detailTaskNameInput.style.height = "auto";
    detailTaskNameInput.style.height = `${detailTaskNameInput.scrollHeight}px`;
}

// Pinta el progreso y los elementos del checklist, o lo oculta si la tarea no lo tiene
function renderTaskChecklist(task) {
    if (!task) return;
    checklistSection.classList.toggle("d-none", !task.hasChecklist);
    enableChecklistBtn.classList.toggle("d-none", task.hasChecklist);
    if (!task.hasChecklist) return;

    const checklist = task.checklist;
    const completed = checklist.filter((item) => item.completed).length;
    const percent = taskManager.getPercent(completed, checklist.length);
    checklistProgressText.textContent = `${percent}% (${completed}/${checklist.length})`;
    checklistProgressBar.style.width = `${percent}%`;
    checklistProgressBar.setAttribute("aria-valuenow", String(percent));

    if (checklist.length === 0) {
        checklistItemsContainer.innerHTML = `<li class="list-group-item text-muted small px-0">Sin elementos en el checklist todavía.</li>`;
        return;
    }

    checklistItemsContainer.innerHTML = checklist.map((item) => `
        <li class="list-group-item d-flex justify-content-between align-items-center gap-2 px-0" data-checklist-id="${item.id}">
            <div class="form-check m-0 flex-grow-1">
                <input class="form-check-input checklist-toggle" type="checkbox" id="chk-${item.id}" ${item.completed ? "checked" : ""}>
                <label class="form-check-label small ${item.completed ? "text-decoration-line-through text-muted" : ""}" for="chk-${item.id}">
                    ${taskManager.escapeHtml(item.text)}
                </label>
            </div>
            <button type="button" class="btn btn-danger-ghost btn-sm py-0 px-2 checklist-delete" title="Eliminar elemento" aria-label="Eliminar elemento">
                <i class="bi bi-x-lg"></i>
            </button>
        </li>
    `).join("");
}

// Abre el detalle con los datos actuales de la tarea
function openTaskDetailModal(taskId) {
    const task = taskManager.getTaskById(taskId);
    if (!task) return;

    activeDetailTaskId = task.id;
    const range = taskManager.getTaskRange(task);
    detailTaskNumberBadge.textContent = `Tarea ${taskManager.getTaskDisplayNumber(task.id)}`;
    detailTaskNameInput.value = task.name;
    detailTaskDescriptionInput.value = task.description;
    detailTaskStartInput.value = range.start;
    detailTaskEndInput.value = range.end;
    detailTaskEndInput.min = range.start;
    newChecklistItemInput.value = "";
    setDetailStatus(task.status);
    setCheckedTag("detailTaskTag", task.tag);
    renderTaskChecklist(task);
    taskDetailModal.show();
}

// Ejecuta una accion del servidor sobre la tarea abierta, avisa si falla y repinta
async function runOnActiveTask(action) {
    if (activeDetailTaskId === null) return false;
    const taskId = activeDetailTaskId;
    let result = false;
    try {
        result = await action(taskId);
    } catch (error) {
        showServerError(error);
    }
    refreshTaskViews(taskId);
    return result;
}

// Cuando el detalle ya se ve se mide el titulo (oculto no se puede medir)
taskDetailModalEl.addEventListener("shown.bs.modal", autoSizeDetailTitle);

// Enter no crea saltos de linea en el titulo
detailTaskNameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") event.preventDefault();
});

// Si se pega texto con saltos de linea se vuelven espacios y la altura se ajusta
detailTaskNameInput.addEventListener("input", () => {
    if (/[\r\n]/.test(detailTaskNameInput.value)) {
        detailTaskNameInput.value = detailTaskNameInput.value.replace(/[\r\n]+/g, " ");
    }
    autoSizeDetailTitle();
});

// Por hacer o Completada solo cambia la marca; se guarda con Guardar cambios
detailStatusToggle.addEventListener("click", (event) => {
    const button = event.target.closest("[data-status]");
    if (button) setDetailStatus(button.dataset.status);
});

// Hasta no puede quedar antes de Desde; si quedo antes se iguala
detailTaskStartInput.addEventListener("change", () => {
    detailTaskEndInput.min = detailTaskStartInput.value;
    if (detailTaskEndInput.value && detailTaskEndInput.value < detailTaskStartInput.value) {
        detailTaskEndInput.value = detailTaskStartInput.value;
    }
});

// Guardar cambios: valida y envia titulo, descripcion, estado, fechas y categoria
saveTaskDetailsBtn.addEventListener("click", async () => {
    if (activeDetailTaskId === null) return;
    const startDate = detailTaskStartInput.value;
    const data = {
        name: detailTaskNameInput.value.trim(),
        description: detailTaskDescriptionInput.value.trim(),
        status: getDetailStatus(),
        startDate,
        endDate: getEffectiveEnd(startDate, detailTaskEndInput.value),
        tag: getCheckedTag("detailTaskTag")
    };
    if (!validDetailInput(activeDetailTaskId, data)) return;

    const saved = await runOnActiveTask((taskId) => taskManager.updateTaskDetails(taskId, data));
    if (saved) showToast("Cambios guardados", "success");
});

// Eliminar tarea: pide confirmacion, borra con DELETE y cierra el detalle
deleteTaskBtn.addEventListener("click", async () => {
    if (activeDetailTaskId === null) return;
    const task = taskManager.getTaskById(activeDetailTaskId);
    const question = `¿Seguro que deseas eliminar "${task ? task.name : "esta tarea"}"?`;

    const confirmed = typeof Swal === "undefined"
        ? confirm(question)
        : (await Swal.fire({
            icon: "warning",
            title: "¿Eliminar tarea?",
            text: question,
            showCancelButton: true,
            confirmButtonText: "Sí, eliminar",
            cancelButtonText: "Cancelar",
            confirmButtonColor: "#dc3545",
            cancelButtonColor: "#495057"
        })).isConfirmed;
    if (!confirmed) return;

    const deleted = await runOnActiveTask((taskId) => taskManager.deleteTask(taskId));
    if (deleted) {
        activeDetailTaskId = null;
        taskDetailModal.hide();
        showToast("Tarea eliminada", "success");
    }
});

// ===== CHECKLIST DEL DETALLE =====

// Activa el checklist y deja el cursor listo para escribir el primer elemento
enableChecklistBtn.addEventListener("click", async () => {
    const enabled = await runOnActiveTask((taskId) => taskManager.setTaskChecklistEnabled(taskId, true));
    if (enabled) newChecklistItemInput.focus();
});

// Quita el checklist de la tarea
removeChecklistBtn.addEventListener("click", () => {
    runOnActiveTask((taskId) => taskManager.setTaskChecklistEnabled(taskId, false));
});

// Agrega un elemento al checklist y limpia el campo si se guardo
addChecklistItemForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = newChecklistItemInput.value.trim();
    if (!text) return;
    const added = await runOnActiveTask((taskId) => taskManager.addChecklistItem(taskId, text));
    if (added) newChecklistItemInput.value = "";
});

// Id del elemento del checklist donde se hizo clic o se marco la casilla
function getChecklistItemId(element) {
    const row = element.closest("[data-checklist-id]");
    return row ? Number(row.dataset.checklistId) : null;
}

// Marcar una casilla; al repintar vuelve a su estado real si fallo
checklistItemsContainer.addEventListener("change", (event) => {
    const toggleInput = event.target.closest(".checklist-toggle");
    const itemId = toggleInput ? getChecklistItemId(toggleInput) : null;
    if (itemId !== null) runOnActiveTask((taskId) => taskManager.toggleChecklistItem(taskId, itemId));
});

// Borrar un elemento con la X
checklistItemsContainer.addEventListener("click", (event) => {
    const deleteBtn = event.target.closest(".checklist-delete");
    const itemId = deleteBtn ? getChecklistItemId(deleteBtn) : null;
    if (itemId !== null) runOnActiveTask((taskId) => taskManager.deleteChecklistItem(taskId, itemId));
});

// ===== TEMA CLARO Y OSCURO =====

// Pone el tema en <html>, lo guarda y marca su boton
function applyThemeState(theme) {
    document.documentElement.setAttribute("data-bs-theme", theme);
    try {
        localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch (error) {
        console.error("No se pudo guardar el tema:", error);
    }
    markActiveButtons(themeButtons, (button) => button.dataset.themeValue === theme);
}

themeButtons.forEach((button) => {
    button.addEventListener("click", () => applyThemeState(button.dataset.themeValue));
});

// Al cargar, los botones marcan el tema que ya puso el script del <head>
applyThemeState(document.documentElement.getAttribute("data-bs-theme") === "light" ? "light" : "dark");

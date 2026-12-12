// Instancia principal de TaskManager para gestionar las tareas
const taskManager = new TaskManager();

// Referencias a elementos del formulario y alertas en el DOM
const taskForm = document.querySelector("#taskForm");
const alertError = document.querySelector("#alertError");

// Referencias del layout nuevo: tablero, barra lateral y encabezado
const board = document.querySelector("#board");
const sidebarEl = document.querySelector("#sidebar");
const filterList = document.querySelector("#filterList");
const weekProgressText = document.querySelector("#weekProgressText");
const weekProgressBar = document.querySelector("#weekProgressBar");
const filterLabel = document.querySelector("#filterLabel");
const mainTitle = document.querySelector("#mainTitle");
const headerChips = document.querySelector("#headerChips");

// Referencias del mini calendario: la seccion completa, el nombre del mes y la cuadricula de dias
const miniCal = document.querySelector("#miniCal");
const calendarMonthLabel = document.querySelector("#calendarMonthLabel");
const calendarGrid = document.querySelector("#calendarGrid");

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
// Selector de estado (Por hacer | Completada) y fechas editables del detalle
const detailStatusToggle = document.querySelector("#detailStatusToggle");
const detailTaskStartInput = document.querySelector("#detailTaskStartInput");
const detailTaskEndInput = document.querySelector("#detailTaskEndInput");
const deleteTaskBtn = document.querySelector("#deleteTaskBtn");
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

// Devuelve la categoria marcada en un grupo de pildoras (por el name de los radios)
function getCheckedTag(groupName) {
    const checked = document.querySelector(`input[name="${groupName}"]:checked`);
    return checked ? checked.value : "Personal";
}

// Marca la pildora de la categoria indicada dentro de un grupo
function setCheckedTag(groupName, tag) {
    document.querySelectorAll(`input[name="${groupName}"]`).forEach((input) => {
        input.checked = input.value === tag;
    });
}

// Marca en el detalle el boton del estado indicado (Por hacer o Completada)
function setDetailStatus(status) {
    if (!detailStatusToggle) return;
    detailStatusToggle.querySelectorAll("[data-status]").forEach((button) => {
        const isActive = button.dataset.status === status;
        button.classList.toggle("is-active", isActive);
        button.setAttribute("aria-pressed", String(isActive));
    });
}

// Lee que estado esta marcado en el detalle
function getDetailStatus() {
    const active = detailStatusToggle ? detailStatusToggle.querySelector("[data-status].is-active") : null;
    return active ? active.dataset.status : "PORHACER";
}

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

// Comprueba si ya existe una tarea con el mismo nombre en dias que se cruzan
// (el cruce de fechas lo calcula taskManager.overlapsRange)
function hasDuplicateTaskInDateRange(name, startDate, endDate) {
    const normalizedName = name.trim().toLowerCase();
    const effectiveEnd = endDate && endDate.trim() !== "" ? endDate : startDate;

    return taskManager.tasks.some((task) => {
        const taskName = (task.name || "").trim().toLowerCase();
        if (taskName !== normalizedName) return false;
        return taskManager.overlapsRange(task, startDate, effectiveEnd);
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

// =========================================================
// ESTADO DE LA INTERFAZ
// Guarda lo que el usuario esta viendo (no son datos de tareas).
//  - view: filtro activo ("hoy", "semana", "todas", "completadas" o "dia")
//  - selectedDay: dia elegido en el calendario (solo en la vista "dia")
//  - calendarMonth: mes que muestra el calendario ("YYYY-MM")
//  - layout: "tablero" o "lista" (se recuerda en localStorage)
//  - expandedColumns: columnas donde se pulso "Ver N mas"
// El filtro siempre arranca en "semana".
// =========================================================
const LAYOUT_STORAGE_KEY = "layout";

// Lee el modo de vista guardado; si no hay uno valido, usa "tablero"
function readSavedLayout() {
    try {
        const saved = localStorage.getItem(LAYOUT_STORAGE_KEY);
        return saved === "lista" ? "lista" : "tablero";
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

// Nombres para armar los titulos ("Sábado, 12 de diciembre")
const DAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MONTH_NAMES = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
];

// Texto pequeno de arriba del titulo segun el filtro
const VIEW_LABELS = {
    hoy: "Hoy",
    semana: "Esta semana",
    todas: "Todas",
    completadas: "Completadas",
    dia: "Día"
};

// Arma "Sábado, 12 de diciembre" a partir de "2026-12-12"
function formatLongDay(dateStr) {
    const date = taskManager.parseDate(dateStr);
    return `${DAY_NAMES[date.getDay()]}, ${date.getDate()} de ${MONTH_NAMES[date.getMonth()]}`;
}

// Arma "Semana del 7 al 13 de diciembre" (o "del 28 de diciembre al 3 de enero" si cambia el mes)
function formatWeekTitle(week) {
    const start = taskManager.parseDate(week.start);
    const end = taskManager.parseDate(week.end);
    if (start.getMonth() === end.getMonth()) {
        return `Semana del ${start.getDate()} al ${end.getDate()} de ${MONTH_NAMES[end.getMonth()]}`;
    }
    return `Semana del ${start.getDate()} de ${MONTH_NAMES[start.getMonth()]} al ${end.getDate()} de ${MONTH_NAMES[end.getMonth()]}`;
}

// Titulo grande segun el filtro activo (el CSS lo pone en mayusculas)
function buildViewTitle(todayStr, week) {
    if (uiState.view === "hoy") return formatLongDay(todayStr);
    if (uiState.view === "todas") return "Todas las tareas";
    if (uiState.view === "completadas") return "Tareas completadas";
    if (uiState.view === "dia" && uiState.selectedDay) return formatLongDay(uiState.selectedDay);
    return formatWeekTitle(week);
}

// Devuelve "1 pendiente" o "5 pendientes" segun el numero
function plural(count, singular, pluralWord) {
    return `${count} ${count === 1 ? singular : pluralWord}`;
}

// Pinta los conteos de los filtros, cual esta activo y el progreso semanal
function renderSidebar(todayStr, week) {
    const counts = taskManager.getCounts(todayStr, week.start, week.end);
    document.querySelectorAll("[data-count]").forEach((element) => {
        element.textContent = counts[element.dataset.count] ?? 0;
    });

    document.querySelectorAll('[data-action="filter"]').forEach((button) => {
        const isActive = button.dataset.view === uiState.view;
        button.classList.toggle("is-active", isActive);
        button.setAttribute("aria-pressed", String(isActive));
    });

    const progress = taskManager.getWeekProgress(week.start, week.end);
    const percent = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
    if (weekProgressText) weekProgressText.textContent = `${progress.done} de ${progress.total}`;
    if (weekProgressBar) {
        weekProgressBar.style.width = `${percent}%`;
        const progressWrapper = weekProgressBar.closest(".progress");
        if (progressWrapper) progressWrapper.setAttribute("aria-valuenow", String(percent));
    }
}

// Pinta el texto del filtro, el titulo y los chips con los conteos de lo que se ve
function renderHeader(columns, todayStr, week) {
    if (filterLabel) filterLabel.textContent = `Filtro: ${VIEW_LABELS[uiState.view] || ""}`;
    if (mainTitle) mainTitle.textContent = buildViewTitle(todayStr, week);
    if (!headerChips) return;

    // Junta las tareas de todas las columnas visibles para contarlas
    const visibleTasks = columns.flatMap((column) => column.tasks);
    const pendingCount = visibleTasks.filter((task) => !taskManager.isCompleted(task)).length;
    const completedCount = visibleTasks.length - pendingCount;
    const checklistCount = visibleTasks.filter((task) => task.hasChecklist).length;
    const overdueCount = visibleTasks.filter((task) => taskManager.isOverdue(task, todayStr)).length;

    const chips = [
        `<span class="chip">${plural(pendingCount, "pendiente", "pendientes")}</span>`,
        `<span class="chip">${plural(completedCount, "completada", "completadas")}</span>`,
        `<span class="chip">${checklistCount} con checklist</span>`
    ];
    // El chip rojo de atrasadas solo aparece si hay alguna
    if (overdueCount > 0) {
        chips.push(`<span class="chip chip-danger">${plural(overdueCount, "atrasada", "atrasadas")}</span>`);
    }
    headerChips.innerHTML = chips.join("");
}

// Dice si un dia del calendario va sombreado segun el filtro activo:
// "Esta semana" sombrea la semana, "Hoy" solo el dia de hoy y los demas filtros nada
function isDayInFilterRange(dateStr, todayStr, week) {
    if (uiState.view === "semana") return week.start <= dateStr && dateStr <= week.end;
    if (uiState.view === "hoy") return dateStr === todayStr;
    return false;
}

// Pinta el mini calendario del mes guardado en uiState.calendarMonth.
// Cada dia lleva un punto: color principal si tiene pendientes, apagado si
// solo tiene completadas e invisible si esta libre
function renderCalendar(todayStr, week) {
    if (!calendarGrid) return;

    // Nombre del mes con la primera letra en mayuscula: "Diciembre 2026"
    const [year, month] = uiState.calendarMonth.split("-").map(Number);
    const monthName = MONTH_NAMES[month - 1];
    if (calendarMonthLabel) {
        calendarMonthLabel.textContent = `${monthName.charAt(0).toUpperCase()}${monthName.slice(1)} ${year}`;
    }

    calendarGrid.innerHTML = taskManager
        .getMonthGridDates(uiState.calendarMonth)
        .map((dateStr) => {
            const date = taskManager.parseDate(dateStr);
            const counts = taskManager.getDayTaskCounts(dateStr);
            const total = counts.pending + counts.completed;
            const isSelected = uiState.view === "dia" && uiState.selectedDay === dateStr;

            // Clases del boton segun lo que representa ese dia
            const classes = ["cal-day"];
            if (!dateStr.startsWith(uiState.calendarMonth)) classes.push("is-other-month");
            if (isDayInFilterRange(dateStr, todayStr, week)) classes.push("in-range");
            if (dateStr === todayStr) classes.push("is-today");
            if (isSelected) classes.push("is-selected");

            // Clase del punto: pendientes, solo completadas o libre
            let dotClass = "cal-dot is-empty";
            if (counts.pending > 0) dotClass = "cal-dot";
            else if (counts.completed > 0) dotClass = "cal-dot is-done";

            // Texto para lectores de pantalla: "12 de diciembre, 2 tareas"
            const taskText = total === 0 ? "sin tareas" : plural(total, "tarea", "tareas");
            const label = `${date.getDate()} de ${MONTH_NAMES[date.getMonth()]}, ${taskText}`;
            const todayAttr = dateStr === todayStr ? ' aria-current="date"' : "";

            return `<button type="button" class="${classes.join(" ")}" data-action="pick-day" data-date="${dateStr}" aria-label="${label}" aria-pressed="${isSelected}"${todayAttr}><span>${date.getDate()}</span><span class="${dotClass}"></span></button>`;
        })
        .join("");
}

// Cuantas tareas se ven por columna antes de mostrar el boton "Ver N mas"
const COLUMN_TASK_LIMIT = 8;

// Pinta las columnas con sus tareas.
// En "Tablero" cada tarea es una tarjeta y las columnas van lado a lado;
// en "Lista" cada tarea es una fila de 52 px y las columnas van una debajo de otra
function renderBoard(columns, todayStr) {
    if (!board) return;
    const isList = uiState.layout === "lista";

    // El CSS usa --columns para saber cuantas columnas dibujar (solo en Tablero)
    board.style.setProperty("--columns", String(columns.length));
    board.classList.toggle("is-list", isList);
    board.classList.toggle("is-single", !isList && columns.length === 1);

    board.innerHTML = columns
        .map((column) => {
            // Con muchas tareas solo se muestran las primeras COLUMN_TASK_LIMIT;
            // el resto aparece al pulsar "Ver N mas" (y se esconde con "Ver menos")
            const isExpanded = uiState.expandedColumns.includes(column.key);
            const visibleTasks = isExpanded ? column.tasks : column.tasks.slice(0, COLUMN_TASK_LIMIT);
            const hiddenCount = column.tasks.length - visibleTasks.length;

            const cardsHtml = column.tasks.length > 0
                ? visibleTasks
                    .map((task) => isList
                        ? taskManager.createTaskRowHtml(task, todayStr)
                        : taskManager.createTaskHtml(task, todayStr))
                    .join("")
                : `<p class="column-empty">${column.emptyText}</p>`;

            // Boton "Ver N mas" si quedan tareas escondidas, o "Ver menos" si ya se desplego
            let moreHtml = "";
            if (hiddenCount > 0) {
                moreHtml = `<button type="button" class="show-more" data-action="expand" data-column="${column.key}">Ver ${hiddenCount} más</button>`;
            } else if (isExpanded && column.tasks.length > COLUMN_TASK_LIMIT) {
                moreHtml = `<button type="button" class="show-more" data-action="collapse" data-column="${column.key}">Ver menos</button>`;
            }

            // "+ Añadir aquí" solo en las columnas que tienen fecha para proponer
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
        })
        .join("");
}

// Pinta toda la interfaz: barra lateral, encabezado y tablero.
// Se llama despues de cada cambio (cuando el servidor ya respondio).
function renderApp() {
    const todayStr = getTodayDateStr();
    const week = taskManager.getWeekRange(todayStr);
    const columns = taskManager.getColumns(uiState.view, todayStr, uiState.selectedDay);

    renderSidebar(todayStr, week);
    renderCalendar(todayStr, week);
    renderHeader(columns, todayStr, week);
    renderLayoutToggle();
    renderBoard(columns, todayStr);
}

// Botones Tablero | Lista del encabezado
const layoutButtons = document.querySelectorAll("[data-layout]");

// Marca como activo el boton del modo de vista que se esta usando
function renderLayoutToggle() {
    layoutButtons.forEach((button) => {
        const isActive = button.dataset.layout === uiState.layout;
        button.classList.toggle("is-active", isActive);
        button.setAttribute("aria-pressed", String(isActive));
    });
}

// Al pulsar Tablero o Lista se cambia el modo, se guarda en localStorage
// (para que al recargar la pagina se mantenga) y se vuelve a pintar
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

// Aviso pequeno en la esquina inferior derecha que se cierra solo a los 2.5 s
// (se usa al completar o reabrir una tarea)
function showToast(title, icon = "success") {
    if (typeof Swal === "undefined") return;
    Swal.fire({
        toast: true,
        position: "bottom-end",
        icon: icon,
        title: title,
        showConfirmButton: false,
        timer: 2500,
        timerProgressBar: true
    });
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
                            ${taskManager.escapeHtml(item.text)}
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
    setDetailStatus(task.status || "PORHACER");
    setCheckedTag("detailTaskTag", task.tag);

    // Fechas actuales de la tarea; "Hasta" no deja elegir un dia antes de "Desde"
    const range = taskManager.getTaskRange(task);
    if (detailTaskStartInput) detailTaskStartInput.value = range.start;
    if (detailTaskEndInput) {
        detailTaskEndInput.value = range.end;
        detailTaskEndInput.min = range.start;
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

// Vuelve a pintar toda la interfaz y el checklist si el modal muestra esa tarea
function refreshTaskViews(taskId) {
    renderApp();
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

    // Pinta ya el titulo, los filtros y los conteos (en cero) para que no se vea la pagina vacia
    renderApp();

    // Mensaje de carga dentro del tablero mientras responde el servidor
    if (board) {
        board.innerHTML = `
            <div class="board-loading">
                <span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                Cargando tareas... la primera carga puede tardar hasta un minuto.
            </div>`;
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
    renderApp();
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
                // La categoria sale de la pildora marcada en el formulario
                await taskManager.addTask(
                    taskData.name,
                    taskData.description,
                    taskData.startDate,
                    effectiveEndDate,
                    getCheckedTag("newTaskTag")
                );
            } catch (error) {
                // No se limpia el formulario para no perder lo escrito
                showServerError(error);
                return;
            } finally {
                isSubmittingTask = false;
            }

            renderApp();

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

// Pide confirmacion con SweetAlert2 y elimina la tarea (DELETE).
// La usa el boton "Eliminar tarea" del modal de detalle.
async function confirmAndDeleteTask(taskId) {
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

    if (!confirmed) return false;

    try {
        await taskManager.deleteTask(taskId);
    } catch (error) {
        showServerError(error);
        return false;
    }

    renderApp();
    return true;
}

// Abre el modal "Nueva tarea" con la fecha de la columna ya puesta.
// Si estaba abierto el rango de fechas se cierra, para que la tarea quede en ese dia
function openNewTaskModalWithDate(dateStr) {
    if (dateStr && newTaskStartDateInput) {
        newTaskStartDateInput.value = dateStr;
        if (endDateWrapper && newTaskEndDateInput && !endDateWrapper.classList.contains("d-none")) {
            endDateWrapper.classList.add("d-none");
            newTaskEndDateInput.value = "";
            if (toggleRangeBtn) {
                toggleRangeBtn.innerHTML = `<i class="bi bi-calendar-range"></i> Elegir rango de fechas`;
            }
        }
        syncDateInputsMin();
    }
    if (newTaskModal) newTaskModal.show();
}

// Al abrirse el modal "Nueva tarea" el cursor queda listo en el titulo
if (newTaskModalEl && newTaskNameInput) {
    newTaskModalEl.addEventListener("shown.bs.modal", () => {
        newTaskNameInput.focus();
    });
}

// Un solo listener para todo el tablero: cada boton dice que hacer con data-action
//  - toggle: completar o reabrir la tarea
//  - open: abrir el modal de detalle
//  - add-here: abrir el modal "Nueva tarea" con la fecha de esa columna
if (board) {
    board.addEventListener("click", async (event) => {
        const actionElement = event.target.closest("[data-action]");
        if (!actionElement || !board.contains(actionElement)) return;
        const action = actionElement.dataset.action;

        if (action === "add-here") {
            openNewTaskModalWithDate(actionElement.dataset.date);
            return;
        }

        // "Ver N mas" / "Ver menos": se recuerda que columnas estan desplegadas
        if (action === "expand" || action === "collapse") {
            const key = actionElement.dataset.column;
            uiState.expandedColumns = uiState.expandedColumns.filter((item) => item !== key);
            if (action === "expand") uiState.expandedColumns.push(key);
            renderApp();
            return;
        }

        const card = actionElement.closest("[data-task-id]");
        if (!card) return;
        const taskId = Number(card.dataset.taskId);

        if (action === "open") {
            openTaskDetailModal(taskId);
            return;
        }

        if (action === "toggle") {
            let changed = false;
            try {
                changed = await taskManager.toggleTaskStatus(taskId);
            } catch (error) {
                showServerError(error);
            }
            // Al volver a pintar, la tarjeta se mueve sola a su nueva columna
            refreshTaskViews(taskId);

            // El aviso solo sale si el servidor guardo el cambio
            if (changed) {
                const task = taskManager.getTaskById(taskId);
                if (task && taskManager.isCompleted(task)) {
                    showToast("Tarea completada", "success");
                } else {
                    showToast("Tarea reabierta", "info");
                }
            }
        }
    });
}

// En celular/tablet cierra el panel lateral para que se vea el resultado
// (en escritorio no hace nada porque ahi el panel siempre esta visible)
function closeSidebarIfOpen() {
    if (sidebarEl && typeof bootstrap !== "undefined") {
        const offcanvas = bootstrap.Offcanvas.getInstance(sidebarEl);
        if (offcanvas) offcanvas.hide();
    }
}

// Filtros de la barra lateral: al pulsar uno se cambia la vista y se vuelve al mes actual
if (filterList) {
    filterList.addEventListener("click", (event) => {
        const button = event.target.closest('[data-action="filter"]');
        if (!button) return;

        uiState.view = button.dataset.view;
        uiState.selectedDay = null;
        uiState.calendarMonth = getTodayDateStr().slice(0, 7);
        // Al cambiar de filtro las columnas vuelven a mostrarse recogidas
        uiState.expandedColumns = [];
        renderApp();
        closeSidebarIfOpen();
    });
}

// Mini calendario: un solo listener para las flechas y los dias
//  - cal-prev / cal-next: cambian el mes que se ve (no cambian el filtro)
//  - pick-day: muestra las tareas de ese dia en el tablero
if (miniCal) {
    miniCal.addEventListener("click", (event) => {
        const button = event.target.closest("[data-action]");
        if (!button || !miniCal.contains(button)) return;
        const action = button.dataset.action;

        if (action === "cal-prev" || action === "cal-next") {
            uiState.calendarMonth = taskManager.shiftMonth(uiState.calendarMonth, action === "cal-next" ? 1 : -1);
            renderApp();
            return;
        }

        if (action === "pick-day") {
            const dateStr = button.dataset.date;
            uiState.view = "dia";
            uiState.selectedDay = dateStr;
            // Si el dia es del mes anterior o siguiente, el calendario salta a ese mes
            uiState.calendarMonth = dateStr.slice(0, 7);
            uiState.expandedColumns = [];
            renderApp();
            closeSidebarIfOpen();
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

// Botones Por hacer | Completada del detalle: solo cambian cual esta marcado;
// el cambio se envia al servidor al pulsar "Guardar cambios"
if (detailStatusToggle) {
    detailStatusToggle.addEventListener("click", (event) => {
        const button = event.target.closest("[data-status]");
        if (button) setDetailStatus(button.dataset.status);
    });
}

// Al cambiar "Desde", "Hasta" no puede quedar antes; si quedo antes se iguala a "Desde"
if (detailTaskStartInput && detailTaskEndInput) {
    detailTaskStartInput.addEventListener("change", () => {
        detailTaskEndInput.min = detailTaskStartInput.value;
        if (detailTaskEndInput.value && detailTaskEndInput.value < detailTaskStartInput.value) {
            detailTaskEndInput.value = detailTaskStartInput.value;
        }
    });
}

// Guarda cambios de titulo, descripcion, estado, fechas y categoria desde el modal de detalles
if (saveTaskDetailsBtn) {
    saveTaskDetailsBtn.addEventListener("click", async () => {
        if (activeDetailTaskId === null) return;
        const taskId = activeDetailTaskId;

        const updatedName = detailTaskNameInput ? detailTaskNameInput.value.trim() : "";
        const updatedDescription = detailTaskDescriptionInput ? detailTaskDescriptionInput.value.trim() : "";
        const updatedStatus = getDetailStatus();
        const updatedStart = detailTaskStartInput ? detailTaskStartInput.value : "";
        // Si "Hasta" queda vacio, la tarea dura solo el dia de "Desde"
        const updatedEnd = detailTaskEndInput && detailTaskEndInput.value ? detailTaskEndInput.value : updatedStart;

        if (!updatedName) {
            showSwalAlert("Titulo requerido", "El titulo de la tarea no puede quedar vacio.");
            return;
        }

        if (!updatedStart) {
            showSwalAlert("Fecha requerida", "La tarea necesita una fecha de inicio (Desde).");
            return;
        }

        if (updatedEnd < updatedStart) {
            showSwalAlert("Rango de fechas invertido", "La fecha Hasta no puede ser anterior a la fecha Desde.");
            return;
        }

        try {
            const saved = await taskManager.updateTaskDetails(taskId, {
                name: updatedName,
                description: updatedDescription,
                status: updatedStatus,
                startDate: updatedStart,
                endDate: updatedEnd,
                tag: getCheckedTag("detailTaskTag")
            });
            if (saved) {
                showToast("Cambios guardados", "success");
            }
        } catch (error) {
            // El modal queda abierto con lo escrito para poder reintentar
            showServerError(error);
        }
        refreshTaskViews(taskId);
    });
}

// Boton "Eliminar tarea" del detalle: pide confirmacion, borra la tarea
// y si se borro cierra el modal (la tarjeta ya desaparecio del tablero)
if (deleteTaskBtn) {
    deleteTaskBtn.addEventListener("click", async () => {
        if (activeDetailTaskId === null) return;
        const taskId = activeDetailTaskId;

        const deleted = await confirmAndDeleteTask(taskId);
        if (deleted) {
            activeDetailTaskId = null;
            if (taskDetailModal) taskDetailModal.hide();
            showToast("Tarea eliminada", "success");
        }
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
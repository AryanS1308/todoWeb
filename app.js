(() => {
  "use strict";

  const STORAGE_KEYS = {
    tasks: "todoApp.tasks",
    filter: "todoApp.filter",
  };

  const VALID_FILTERS = new Set(["all", "active", "completed"]);

  const DEFAULT_TASK_TEXTS = ["Eat", "Sleep"];

  const form = document.getElementById("todo-form");
  const input = document.getElementById("todo-input");
  const feedback = document.getElementById("input-feedback");
  const todoList = document.getElementById("todo-list");
  const emptyState = document.getElementById("empty-state");
  const filterButtons = Array.from(document.querySelectorAll(".filter-btn"));
  const remainingBadge = document.getElementById("remaining-badge");
  const todoCounter = document.getElementById("todo-counter");
  const clearCompletedBtn = document.getElementById("clear-completed-btn");
  const statusAnnouncer = document.getElementById("status-announcer");

  let tasks = loadTasks();
  let currentFilter = loadFilter();
  let editingId = null;

  function createTaskId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `task-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function createDefaultTasks() {
    return DEFAULT_TASK_TEXTS.map((text, index) => ({
      id: `default-${index + 1}`,
      text,
      completed: false,
      createdAt: Date.now() + index,
    }));
  }

  function safeGetStorageItem(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      console.warn(`Unable to read localStorage key "${key}".`, error);
      return null;
    }
  }

  function safeSetStorageItem(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (error) {
      console.warn(`Unable to write localStorage key "${key}".`, error);
    }
  }

  function normalizeTask(entry, seenIds) {
    if (!entry || typeof entry !== "object") {
      return null;
    }

    const rawText = typeof entry.text === "string" ? entry.text.trim() : "";
    if (!rawText) {
      return null;
    }

    let id = typeof entry.id === "string" && entry.id.trim() ? entry.id.trim() : createTaskId();
    while (seenIds.has(id)) {
      id = createTaskId();
    }
    seenIds.add(id);

    const createdAt =
      typeof entry.createdAt === "number" && Number.isFinite(entry.createdAt)
        ? entry.createdAt
        : Date.now();

    return {
      id,
      text: rawText,
      completed: Boolean(entry.completed),
      createdAt,
    };
  }

  function loadTasks() {
    const raw = safeGetStorageItem(STORAGE_KEYS.tasks);

    // Preserve the original starter tasks on first load only.
    if (raw === null) {
      return createDefaultTasks();
    }

    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }

      const seenIds = new Set();
      return parsed
        .map((entry) => normalizeTask(entry, seenIds))
        .filter((task) => task !== null);
    } catch (error) {
      console.warn("Corrupted tasks in localStorage; falling back to an empty list.", error);
      return [];
    }
  }

  function saveTasks() {
    safeSetStorageItem(STORAGE_KEYS.tasks, JSON.stringify(tasks));
  }

  function loadFilter() {
    const raw = safeGetStorageItem(STORAGE_KEYS.filter);
    if (!raw) {
      return "all";
    }
    return VALID_FILTERS.has(raw) ? raw : "all";
  }

  function saveFilter() {
    safeSetStorageItem(STORAGE_KEYS.filter, currentFilter);
  }

  function announce(message) {
    statusAnnouncer.textContent = "";
    window.requestAnimationFrame(() => {
      statusAnnouncer.textContent = message;
    });
  }

  function setInputFeedback(message) {
    feedback.textContent = message;
    input.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function getFilteredTasks() {
    if (currentFilter === "active") {
      return tasks.filter((task) => !task.completed);
    }
    if (currentFilter === "completed") {
      return tasks.filter((task) => task.completed);
    }
    return tasks;
  }

  function getEmptyMessage() {
    if (tasks.length === 0) {
      return "No tasks yet. Add your first todo above!";
    }
    if (currentFilter === "active") {
      return "No active tasks remaining — you are all caught up!";
    }
    if (currentFilter === "completed") {
      return "No completed tasks yet. Check off a task to see it here.";
    }
    return "No tasks to display.";
  }

  function updateSummary() {
    const remainingCount = tasks.filter((task) => !task.completed).length;
    const completedCount = tasks.length - remainingCount;
    const noun = remainingCount === 1 ? "task" : "tasks";

    remainingBadge.textContent = `${remainingCount} left`;
    todoCounter.textContent = `${remainingCount} ${noun} remaining`;

    clearCompletedBtn.disabled = completedCount === 0;
    clearCompletedBtn.textContent =
      completedCount > 0 ? `Clear Completed (${completedCount})` : "Clear Completed";
  }

  function updateFilterControls() {
    filterButtons.forEach((button) => {
      const isActive = button.dataset.filter === currentFilter;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
    });
  }

  function createTaskElement(task) {
    const item = document.createElement("li");
    item.className = "todo-item";
    item.dataset.id = task.id;

    if (task.completed) {
      item.classList.add("completed");
    }

    const isEditing = editingId === task.id;
    if (isEditing) {
      item.classList.add("editing");
    }

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "todo-checkbox";
    checkbox.checked = task.completed;
    checkbox.setAttribute(
      "aria-label",
      task.completed
        ? `Mark "${task.text}" as active`
        : `Mark "${task.text}" as completed`
    );

    const actions = document.createElement("div");
    actions.className = "todo-actions";

    if (isEditing) {
      const editInput = document.createElement("input");
      editInput.type = "text";
      editInput.className = "todo-edit-input";
      editInput.value = task.text;
      editInput.setAttribute("aria-label", `Edit task "${task.text}"`);

      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "item-btn save-btn";
      saveBtn.dataset.action = "save";
      saveBtn.textContent = "Save";

      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "item-btn cancel-btn";
      cancelBtn.dataset.action = "cancel";
      cancelBtn.textContent = "Cancel";

      actions.append(saveBtn, cancelBtn);
      item.append(checkbox, editInput, actions);
    } else {
      const textSpan = document.createElement("span");
      textSpan.className = "todo-text";
      textSpan.textContent = task.text;
      textSpan.title = "Double-click to edit";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "item-btn edit-btn";
      editBtn.dataset.action = "edit";
      editBtn.textContent = "Edit";
      editBtn.setAttribute("aria-label", `Edit "${task.text}"`);

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "item-btn delete";
      deleteBtn.dataset.action = "delete";
      deleteBtn.textContent = "Delete";
      deleteBtn.setAttribute("aria-label", `Delete "${task.text}"`);

      actions.append(editBtn, deleteBtn);
      item.append(checkbox, textSpan, actions);
    }

    return item;
  }

  function render() {
    updateFilterControls();
    updateSummary();

    const visibleTasks = getFilteredTasks();
    const fragment = document.createDocumentFragment();

    visibleTasks.forEach((task) => {
      fragment.appendChild(createTaskElement(task));
    });

    todoList.replaceChildren(fragment);

    if (visibleTasks.length === 0) {
      emptyState.textContent = getEmptyMessage();
      emptyState.hidden = false;
    } else {
      emptyState.hidden = true;
    }
  }

  function addTask(rawText) {
    const trimmed = rawText.trim();
    if (!trimmed) {
      setInputFeedback("Please enter a task before adding.");
      input.focus();
      return;
    }

    setInputFeedback("");

    const newTask = {
      id: createTaskId(),
      text: trimmed,
      completed: false,
      createdAt: Date.now(),
    };

    tasks.push(newTask);
    saveTasks();

    if (currentFilter === "completed") {
      currentFilter = "all";
      saveFilter();
    }

    input.value = "";
    render();
    announce(`Added "${newTask.text}".`);
  }

  function toggleTask(id, completed) {
    const visibleBefore = getFilteredTasks();
    const visibleIndex = visibleBefore.findIndex((entry) => entry.id === id);
    const task = tasks.find((entry) => entry.id === id);
    if (!task) {
      return;
    }

    task.completed = completed;
    saveTasks();
    render();

    const checkbox = todoList.querySelector(
      `.todo-item[data-id="${CSS.escape(id)}"] .todo-checkbox`
    );
    if (checkbox) {
      checkbox.focus();
    } else {
      const remainingVisible = getFilteredTasks();
      if (remainingVisible.length === 0) {
        input.focus();
      } else {
        const nextFocusIndex = Math.min(Math.max(visibleIndex, 0), remainingVisible.length - 1);
        const nextCheckbox = todoList.querySelector(
          `.todo-item[data-id="${CSS.escape(remainingVisible[nextFocusIndex].id)}"] .todo-checkbox`
        );
        if (nextCheckbox) {
          nextCheckbox.focus();
        }
      }
    }

    announce(
      completed
        ? `Marked "${task.text}" as completed.`
        : `Marked "${task.text}" as active.`
    );
  }

  function startEditing(id) {
    const task = tasks.find((entry) => entry.id === id);
    if (!task) {
      return;
    }

    editingId = id;
    render();

    const editInput = todoList.querySelector(
      `.todo-item[data-id="${CSS.escape(id)}"] .todo-edit-input`
    );
    if (editInput) {
      editInput.focus();
      editInput.setSelectionRange(editInput.value.length, editInput.value.length);
    }
  }

  function cancelEditing(id) {
    editingId = null;
    render();

    const editBtn = todoList.querySelector(
      `.todo-item[data-id="${CSS.escape(id)}"] .edit-btn`
    );
    if (editBtn) {
      editBtn.focus();
    }
  }

  function saveEditing(id) {
    const task = tasks.find((entry) => entry.id === id);
    if (!task) {
      editingId = null;
      render();
      return;
    }

    const editInput = todoList.querySelector(
      `.todo-item[data-id="${CSS.escape(id)}"] .todo-edit-input`
    );
    if (!editInput) {
      return;
    }

    const nextText = editInput.value.trim();
    if (!nextText) {
      announce("Task cannot be empty. Enter text or press Escape to cancel.");
      editInput.setAttribute("aria-invalid", "true");
      editInput.focus();
      return;
    }

    const changed = nextText !== task.text;
    task.text = nextText;
    editingId = null;
    saveTasks();
    render();

    const editBtn = todoList.querySelector(
      `.todo-item[data-id="${CSS.escape(id)}"] .edit-btn`
    );
    if (editBtn) {
      editBtn.focus();
    }

    announce(changed ? `Updated task to "${nextText}".` : "No changes made.");
  }

  function deleteTask(id) {
    const visibleBefore = getFilteredTasks();
    const visibleIndex = visibleBefore.findIndex((task) => task.id === id);
    const taskIndex = tasks.findIndex((task) => task.id === id);
    if (taskIndex === -1) {
      return;
    }

    const [removed] = tasks.splice(taskIndex, 1);
    if (editingId === id) {
      editingId = null;
    }

    saveTasks();
    render();
    announce(`Deleted "${removed.text}".`);

    const remainingVisible = getFilteredTasks();
    if (remainingVisible.length === 0) {
      input.focus();
      return;
    }

    const nextFocusIndex = Math.min(Math.max(visibleIndex, 0), remainingVisible.length - 1);
    const nextTask = remainingVisible[nextFocusIndex];
    const nextDeleteBtn = todoList.querySelector(
      `.todo-item[data-id="${CSS.escape(nextTask.id)}"] .delete`
    );
    if (nextDeleteBtn) {
      nextDeleteBtn.focus();
    }
  }

  function clearCompleted() {
    const completedCount = tasks.filter((task) => task.completed).length;
    if (completedCount === 0) {
      return;
    }

    const editingTask = tasks.find((task) => task.id === editingId);
    if (editingTask && editingTask.completed) {
      editingId = null;
    }

    tasks = tasks.filter((task) => !task.completed);
    saveTasks();
    render();

    const noun = completedCount === 1 ? "task" : "tasks";
    announce(`Cleared ${completedCount} completed ${noun}.`);
    input.focus();
  }

  function setFilter(nextFilter) {
    if (!VALID_FILTERS.has(nextFilter) || nextFilter === currentFilter) {
      return;
    }

    currentFilter = nextFilter;
    editingId = null;
    saveFilter();
    render();
    announce(`Showing ${nextFilter} tasks.`);
  }

  // Event Listeners
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    addTask(input.value);
  });

  input.addEventListener("input", () => {
    if (feedback.textContent) {
      setInputFeedback("");
    }
  });

  filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      setFilter(button.dataset.filter);
    });
  });

  clearCompletedBtn.addEventListener("click", clearCompleted);

  todoList.addEventListener("change", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.classList.contains("todo-checkbox")) {
      return;
    }

    const listItem = target.closest(".todo-item");
    if (!listItem || !listItem.dataset.id) {
      return;
    }

    toggleTask(listItem.dataset.id, target.checked);
  });

  todoList.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }

    const button = target.closest("button[data-action]");
    if (!button) {
      return;
    }

    const listItem = button.closest(".todo-item");
    if (!listItem || !listItem.dataset.id) {
      return;
    }

    const { id } = listItem.dataset;
    const { action } = button.dataset;

    if (action === "delete") {
      deleteTask(id);
    } else if (action === "edit") {
      startEditing(id);
    } else if (action === "save") {
      saveEditing(id);
    } else if (action === "cancel") {
      cancelEditing(id);
    }
  });

  todoList.addEventListener("dblclick", (event) => {
    const target = event.target;
    if (!(target instanceof Element) || !target.classList.contains("todo-text")) {
      return;
    }

    const listItem = target.closest(".todo-item");
    if (!listItem || !listItem.dataset.id) {
      return;
    }

    startEditing(listItem.dataset.id);
  });

  todoList.addEventListener("input", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.classList.contains("todo-edit-input")) {
      return;
    }
    if (target.getAttribute("aria-invalid") === "true" && target.value.trim()) {
      target.removeAttribute("aria-invalid");
    }
  });

  todoList.addEventListener("keydown", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.classList.contains("todo-edit-input")) {
      return;
    }

    const listItem = target.closest(".todo-item");
    if (!listItem || !listItem.dataset.id) {
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      saveEditing(listItem.dataset.id);
    } else if (event.key === "Escape") {
      event.preventDefault();
      cancelEditing(listItem.dataset.id);
    }
  });

  render();
})();

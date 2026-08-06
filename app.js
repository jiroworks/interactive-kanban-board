document.addEventListener('DOMContentLoaded', () => {
  const board = document.getElementById('main-board');
  const announcer = document.getElementById('sr-announcer');

  const STORAGE_KEY = 'kanban_board_state_v2';

  const defaultState = [
    { id: 'task-1', column: 'todo', title: 'Design System Tokens & Custom Properties', priority: 'high' },
    { id: 'task-2', column: 'in-progress', title: 'Implement Native Drag & Drop Architecture', priority: 'medium' },
    { id: 'task-3', column: 'done', title: 'Audit WCAG 2.1 AA Keyboard Accessibility', priority: 'low' }
  ];

  let state = loadState();
  let draggedCard = null;
  let dropPlaceholder = null;
  let activePortalMenu = null;
  let activeDropdownTrigger = null;

  // Tracks every card currently in edit mode -> { saveEdit, cancelEdit }.
  // Populated/cleared by startInlineEditing() so the global outside-click
  // handler (registered once, below) can commit the right card's edit.
  const activeCardEdits = new Map();

  const PRIORITY_OPTIONS = [
    { val: 'high', label: 'High', class: 'dot-high' },
    { val: 'medium', label: 'Medium', class: 'dot-medium' },
    { val: 'low', label: 'Low', class: 'dot-low' }
  ];

  function getPriorityMeta(val) {
    return PRIORITY_OPTIONS.find(p => p.val === val) || PRIORITY_OPTIONS[1];
  }

  function announce(message) {
    if (announcer) announcer.textContent = message;
  }

  function loadState() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error('State parse error:', e); }
    }
    return JSON.parse(JSON.stringify(defaultState));
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function updateTaskCounts() {
    ['todo', 'in-progress', 'done'].forEach(colId => {
      const list = document.getElementById(`list-${colId}`);
      const countEl = document.getElementById(`count-${colId}`);
      if (list && countEl) {
        const count = list.querySelectorAll('.task-card').length;
        countEl.textContent = count;
        countEl.setAttribute('aria-label', `${count} task${count === 1 ? '' : 's'}`);
      }
    });
  }

  // --- Portal Dropdown System ---
  function closePortalDropdown() {
    if (activePortalMenu) {
      activePortalMenu.remove();
      activePortalMenu = null;
    }
    if (activeDropdownTrigger) {
      activeDropdownTrigger.setAttribute('aria-expanded', 'false');
      activeDropdownTrigger = null;
    }
  }

  function openPortalDropdown(wrapper) {
    const trigger = wrapper.querySelector('.custom-dropdown-trigger');
    const hiddenInput = wrapper.querySelector('.priority-hidden-input');
    if (!trigger || !hiddenInput) return;

    if (activeDropdownTrigger === trigger) {
      closePortalDropdown();
      return;
    }

    closePortalDropdown();

    activeDropdownTrigger = trigger;
    trigger.setAttribute('aria-expanded', 'true');

    const menu = document.createElement('div');
    menu.className = 'portal-dropdown-menu';
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', 'Priority options');

    PRIORITY_OPTIONS.forEach(p => {
      const option = document.createElement('div');
      option.className = `portal-dropdown-option ${hiddenInput.value === p.val ? 'selected' : ''}`;
      option.setAttribute('role', 'option');
      option.setAttribute('tabindex', '0');
      option.setAttribute('aria-selected', hiddenInput.value === p.val ? 'true' : 'false');
      option.dataset.value = p.val;
      option.innerHTML = `<span class="dot-indicator ${p.class}"></span><span>${p.label}</span>`;

      option.addEventListener('click', () => selectPriorityOption(p.val, p.label, wrapper));
      option.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          // The portal menu lives on document.body, outside the card's DOM
          // subtree, so this keydown can never actually bubble into the
          // card-edit-form's own keydown listener. Still, stop propagation
          // defensively so no future document/global keydown listener can
          // double-handle this Enter press.
          e.preventDefault();
          e.stopPropagation();
          selectPriorityOption(p.val, p.label, wrapper);
          // Enter = select AND confirm. Dispatch a real, bubbling event from
          // the (still-attached) wrapper element itself, so any ancestor
          // form — e.g. the inline card-edit form — can treat "Enter on a
          // priority option" the same as "Enter in the title field": save
          // immediately, instead of leaving the user to press Enter again.
          wrapper.dispatchEvent(new CustomEvent('priority-select-enter', { bubbles: true }));
        } else if (e.key === ' ') {
          // Space = select only, no implicit save — matches standard
          // listbox/combobox conventions where Space picks without submitting.
          e.preventDefault();
          e.stopPropagation();
          selectPriorityOption(p.val, p.label, wrapper);
        }
      });

      menu.appendChild(option);
    });

    document.body.appendChild(menu);
    activePortalMenu = menu;

    const rect = trigger.getBoundingClientRect();
    const menuHeight = menu.offsetHeight || 120;
    const spaceBelow = window.innerHeight - rect.bottom;

    if (spaceBelow < menuHeight + 10) {
      menu.style.top = `${rect.top - menuHeight - 6}px`;
    } else {
      menu.style.top = `${rect.bottom + 6}px`;
    }
    menu.style.left = `${rect.left}px`;
  }

  function selectPriorityOption(val, label, wrapper) {
    const hiddenInput = wrapper.querySelector('.priority-hidden-input');
    const triggerLabel = wrapper.querySelector('.dropdown-label');
    const triggerDot = wrapper.querySelector('.dot-indicator');
    const triggerToRefocus = activeDropdownTrigger;

    if (hiddenInput) {
      hiddenInput.value = val;
      // Dispatch a real, bubbling change event so any ancestor listener
      // (e.g. the inline card-edit form) can react to the new priority,
      // even though the value was set programmatically rather than by
      // native <select> interaction.
      hiddenInput.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (triggerLabel) triggerLabel.textContent = label;
    if (triggerDot) triggerDot.className = `dot-indicator dot-${val}`;

    closePortalDropdown();

    // Move focus to the form's primary action button (Save / Save task)
    // rather than back to the trigger. If we refocus the trigger, a
    // follow-up Enter press just re-toggles the dropdown open again
    // (native button-activation behavior) instead of doing anything useful
    // — which is exactly what made "select a priority, then press Enter"
    // silently fail to save. Landing on Save means Enter now does the
    // obvious, expected thing.
    const containingForm = wrapper.closest('.card-edit-form, .add-task-form');
    const primaryAction = containingForm && containingForm.querySelector('.btn-primary');
    if (primaryAction) {
      primaryAction.focus();
    } else if (triggerToRefocus) {
      triggerToRefocus.focus();
    }
  }

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('.custom-dropdown-trigger');
    if (trigger) {
      const wrapper = trigger.closest('.custom-dropdown-wrapper');
      if (wrapper) openPortalDropdown(wrapper);
      return;
    }
    if (activePortalMenu && !activePortalMenu.contains(e.target)) {
      closePortalDropdown();
    }
  });

  window.addEventListener('resize', closePortalDropdown);
  document.addEventListener('scroll', closePortalDropdown, true);

  // --- Auto-commit on Outside Click ---
  // The priority dropdown is a portal appended to document.body, not a
  // descendant of the card — so a plain "did the click land inside the
  // card?" check would misfire and auto-save mid-selection. We treat a
  // click as "still inside the edit form" if it's inside the card itself
  // OR inside/On the portal dropdown menu (including its options, checked
  // via closest() so it still matches even if the option was already
  // detached from the DOM by its own click handler before this listener runs).
  function isClickInsideEditInteraction(card, target) {
    if (card.contains(target)) return true;
    if (target.closest('.portal-dropdown-menu, .portal-dropdown-option')) return true;
    return false;
  }

  function handleOutsideEditClick(e) {
    if (activeCardEdits.size === 0) return;

    // Snapshot entries first: saveEdit() synchronously re-renders (and
    // deregisters) its card, so mutating the Map mid-iteration is avoided.
    Array.from(activeCardEdits.entries()).forEach(([card, controls]) => {
      if (!activeCardEdits.has(card)) return; // already committed by an earlier entry in this pass

      if (!document.body.contains(card)) {
        // Card was removed from the DOM some other way —
        // just drop the stale registry entry, nothing to save.
        activeCardEdits.delete(card);
        return;
      }

      if (!isClickInsideEditInteraction(card, e.target)) {
        controls.saveEdit();
      }
    });
  }

  document.addEventListener('click', handleOutsideEditClick);

  // --- Refined Inline Task Editing (Title + Priority) ---
  function startInlineEditing(card) {
    if (card.classList.contains('editing')) return;

    const taskId = card.dataset.taskId;
    const taskObj = state.find(t => t.id === taskId);
    if (!taskObj) return;

    card.classList.add('editing');
    card.draggable = false;

    const originalContent = card.innerHTML;
    const currentPriority = getPriorityMeta(taskObj.priority);

    card.innerHTML = `
      <div class="card-edit-form">
        <input
          type="text"
          class="inline-edit-input js-title-input"
          value="${escapeHTML(taskObj.title)}"
          placeholder="Task title..."
          aria-label="Edit task title"
        />

        <div class="form-toolbar">
          <div class="custom-dropdown-wrapper">
            <button type="button" class="custom-dropdown-trigger" aria-haspopup="listbox" aria-expanded="false" aria-label="Select priority">
              <span class="dot-indicator ${currentPriority.class}" aria-hidden="true"></span>
              <span class="dropdown-label">${currentPriority.label}</span>
              <svg class="dropdown-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
            </button>
            <input type="hidden" class="priority-hidden-input" value="${taskObj.priority}">
          </div>

          <div class="button-group">
            <button type="button" class="btn btn-secondary btn-sm js-cancel-edit">Cancel</button>
            <button type="button" class="btn btn-primary btn-sm js-save-edit">Save</button>
          </div>
        </div>
      </div>
    `;

    const form = card.querySelector('.card-edit-form');
    const titleInput = card.querySelector('.js-title-input');
    const priorityHiddenInput = card.querySelector('.priority-hidden-input');
    const saveBtn = card.querySelector('.js-save-edit');
    const cancelBtn = card.querySelector('.js-cancel-edit');

    titleInput.focus();
    titleInput.setSelectionRange(titleInput.value.length, titleInput.value.length);

    let isSaving = false;
    let isDirty = false;

    // Single source of truth for what would be saved right now — both the
    // Save button and the Enter-key path read through this, so title and
    // priority are always captured together rather than via two separate
    // (and potentially out-of-sync) code paths.
    function getFormValues() {
      return {
        title: titleInput.value.trim(),
        priority: priorityHiddenInput.value
      };
    }

    function markDirty() {
      isDirty = true;
      saveBtn.classList.add('has-changes');
    }

    // Title edits flag dirty state via native 'input'.
    titleInput.addEventListener('input', markDirty);

    // Priority edits flag dirty state via the 'change' event now dispatched
    // by selectPriorityOption() whenever a new priority is chosen from the
    // dropdown — this is what guarantees a dropdown-only edit (no title
    // change) still gets picked up by Save.
    form.addEventListener('change', (e) => {
      if (e.target === priorityHiddenInput) markDirty();
    });

    // Pressing Enter to choose a priority option should behave like pressing
    // Enter in the title field: confirm and save immediately, rather than
    // just closing the dropdown and leaving the change unsaved.
    form.addEventListener('priority-select-enter', () => {
      saveEdit();
    });

    function saveEdit() {
      if (isSaving) return;
      isSaving = true;

      const { title: newTitle, priority: newPriority } = getFormValues();

      if (!newTitle) {
        titleInput.classList.add('input-error');
        announce('Error: Task title cannot be empty.');
        setTimeout(() => titleInput.classList.remove('input-error'), 400);
        isSaving = false;
        titleInput.focus();
        return;
      }

      closePortalDropdown();
      taskObj.title = newTitle;
      taskObj.priority = newPriority;
      saveState();
      isDirty = false;
      activeCardEdits.delete(card);

      restoreCardView(card, taskObj);
      announce(`Task updated to "${newTitle}" with ${newPriority} priority.`);
    }

    function cancelEdit() {
      closePortalDropdown();
      activeCardEdits.delete(card);
      card.innerHTML = originalContent;
      card.classList.remove('editing');
      card.draggable = true;
      announce('Edit cancelled.');
    }

    // Register this card as actively editing so the global outside-click
    // handler (see handleOutsideEditClick) can auto-commit it.
    activeCardEdits.set(card, { saveEdit, cancelEdit });

    // Explicit Save button click handler — this is the primary, always-
    // available save path and does not depend on any keyboard focus state.
    saveBtn.addEventListener('click', saveEdit);
    cancelBtn.addEventListener('click', cancelEdit);

    // Bound at the form-container level (not just the title input) so a
    // keyboard user tabbed onto the dropdown trigger or Save/Cancel buttons
    // still gets consistent Enter/Escape handling.
    form.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target === titleInput) {
        e.preventDefault();
        saveEdit();
      } else if (e.key === 'Escape') {
        if (activePortalMenu) {
          e.stopPropagation();
          closePortalDropdown();
        } else {
          e.preventDefault();
          cancelEdit();
        }
      }
    });
  }

  function restoreCardView(card, task) {
    card.classList.remove('editing');
    card.draggable = true;
    card.setAttribute('aria-label', `Task: ${task.title}, Priority: ${task.priority}`);

    card.innerHTML = `
      <div class="task-card-header">
        <span class="drag-handle" title="Drag or use Alt + Arrow keys to reorder">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="9" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="19" r="1"/></svg>
        </span>
        <div class="card-actions">
          <button class="action-btn edit-btn" title="Edit task title and priority" aria-label="Edit task">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="action-btn delete-btn" title="Delete task" aria-label="Delete task">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
          </button>
        </div>
      </div>
      <h3 class="task-title">${escapeHTML(task.title)}</h3>
      <div class="task-footer">
        <span class="priority-badge priority-${task.priority}">${task.priority}</span>
      </div>
    `;
  }

  // --- Card Deletion ---
  function deleteTask(card) {
    const taskId = card.dataset.taskId;
    const title = card.querySelector('.task-title')?.textContent || 'Task';

    card.classList.add('deleting');

    setTimeout(() => {
      card.remove();
      state = state.filter(t => t.id !== taskId);
      saveState();
      updateTaskCounts();
      announce(`${title} deleted.`);
    }, 200);
  }

  board.addEventListener('click', (e) => {
    const editBtn = e.target.closest('.edit-btn');
    const deleteBtn = e.target.closest('.delete-btn');

    if (editBtn) {
      e.stopPropagation();
      // stopPropagation() means this click never reaches the document-level
      // handleOutsideEditClick listener, so run it explicitly here — clicking
      // Edit on another card is still "outside" any card currently being
      // edited and should commit it first.
      handleOutsideEditClick(e);
      const card = editBtn.closest('.task-card');
      if (card) startInlineEditing(card);
    } else if (deleteBtn) {
      e.stopPropagation();
      handleOutsideEditClick(e);
      const card = deleteBtn.closest('.task-card');
      if (card) deleteTask(card);
    }
  });

  // --- Keyboard Reordering Mechanics (WCAG 2.1 AA) ---
  board.addEventListener('keydown', (e) => {
    const card = e.target.closest('.task-card');
    if (!card || card.classList.contains('editing')) return;

    if (!e.altKey) return;

    const list = card.parentElement;
    const currentColumn = card.closest('.kanban-column');
    if (!list || !currentColumn) return;

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = card.previousElementSibling;
      if (prev && prev.classList.contains('task-card')) {
        list.insertBefore(card, prev);
        card.focus();
        syncAndAnnounceReorder(card, 'up');
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = card.nextElementSibling;
      if (next && next.classList.contains('task-card')) {
        list.insertBefore(next, card);
        card.focus();
        syncAndAnnounceReorder(card, 'down');
      }
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const columns = [...document.querySelectorAll('.kanban-column')];
      const colIndex = columns.indexOf(currentColumn);
      const targetIndex = e.key === 'ArrowRight' ? colIndex + 1 : colIndex - 1;

      if (targetIndex >= 0 && targetIndex < columns.length) {
        const targetList = columns[targetIndex].querySelector('.task-list');
        if (targetList) {
          targetList.appendChild(card);
          card.focus();
          syncAndAnnounceReorder(card, `moved to ${columns[targetIndex].dataset.columnId}`);
        }
      }
    }
  });

  function syncAndAnnounceReorder(card, direction) {
    rebuildStateFromDOM();
    saveState();
    updateTaskCounts();
    const title = card.querySelector('.task-title')?.textContent || 'Task';
    announce(`${title} reordered ${direction}.`);
  }

  // --- Native Drag & Drop ---
  function createDropPlaceholder() {
    const placeholder = document.createElement('div');
    placeholder.className = 'drop-placeholder';
    return placeholder;
  }

  function getDragAfterElement(container, y) {
    const draggableElements = [...container.querySelectorAll('.task-card:not(.is-dragging)')];

    return draggableElements.reduce((closest, child) => {
      const box = child.getBoundingClientRect();
      const offset = y - box.top - box.height / 2;
      if (offset < 0 && offset > closest.offset) {
        return { offset: offset, element: child };
      } else {
        return closest;
      }
    }, { offset: Number.NEGATIVE_INFINITY }).element;
  }

  board.addEventListener('dragstart', (e) => {
    const card = e.target.closest('.task-card');
    if (!card || card.classList.contains('editing')) return;

    draggedCard = card;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', card.dataset.taskId);

    setTimeout(() => card.classList.add('is-dragging'), 0);
    if (!dropPlaceholder) dropPlaceholder = createDropPlaceholder();
  });

  board.addEventListener('dragend', (e) => {
    const card = e.target.closest('.task-card');
    if (card) card.classList.remove('is-dragging');

    if (dropPlaceholder && dropPlaceholder.parentNode) {
      dropPlaceholder.parentNode.removeChild(dropPlaceholder);
    }

    document.querySelectorAll('.kanban-column').forEach(col => col.classList.remove('drag-over'));
    draggedCard = null;
  });

  board.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    const column = e.target.closest('.kanban-column');
    if (!column) return;

    document.querySelectorAll('.kanban-column').forEach(col => {
      col.classList.toggle('drag-over', col === column);
    });

    const list = column.querySelector('.task-list');
    if (!list) return;

    const afterElement = getDragAfterElement(list, e.clientY);
    if (afterElement == null) {
      list.appendChild(dropPlaceholder);
    } else {
      list.insertBefore(dropPlaceholder, afterElement);
    }
  });

  board.addEventListener('dragleave', (e) => {
    const column = e.target.closest('.kanban-column');
    if (column && !column.contains(e.relatedTarget)) {
      column.classList.remove('drag-over');
    }
  });

  board.addEventListener('drop', (e) => {
    e.preventDefault();
    const column = e.target.closest('.kanban-column');
    if (!column || !draggedCard) return;

    const list = column.querySelector('.task-list');
    const targetColumnId = column.dataset.columnId;

    if (dropPlaceholder && dropPlaceholder.parentNode) {
      list.insertBefore(draggedCard, dropPlaceholder);
      dropPlaceholder.parentNode.removeChild(dropPlaceholder);
    } else {
      list.appendChild(draggedCard);
    }

    rebuildStateFromDOM();
    saveState();
    updateTaskCounts();

    column.classList.remove('drag-over');
    announce(`Task moved to ${targetColumnId}`);
  });

  function rebuildStateFromDOM() {
    const newState = [];
    document.querySelectorAll('.kanban-column').forEach(col => {
      const columnId = col.dataset.columnId;
      col.querySelectorAll('.task-card').forEach(card => {
        const taskId = card.dataset.taskId;
        const existingTask = state.find(t => t.id === taskId);
        if (existingTask) {
          newState.push({ ...existingTask, column: columnId });
        }
      });
    });
    state = newState;
  }

  // --- Task Creation Forms ---
  document.querySelectorAll('.add-task-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const container = btn.closest('.add-task-container');
      const form = container.querySelector('.add-task-form');
      btn.classList.add('hidden');
      form.classList.remove('hidden');
      const input = form.querySelector('.task-input');
      if (input) input.focus();
    });
  });

  document.querySelectorAll('.cancel-add-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const container = btn.closest('.add-task-container');
      const form = container.querySelector('.add-task-form');
      const addBtn = container.querySelector('.add-task-btn');
      form.reset();
      form.classList.add('hidden');
      addBtn.classList.remove('hidden');
      closePortalDropdown();
    });
  });

  document.querySelectorAll('.add-task-form').forEach(form => {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const columnId = form.dataset.column;
      const input = form.querySelector('.task-input');
      const priorityInput = form.querySelector('.priority-hidden-input');
      const title = input.value.trim();
      const priority = priorityInput ? priorityInput.value : 'medium';

      if (!title) return;

      const newTask = {
        id: `task-${Date.now()}`,
        column: columnId,
        title,
        priority
      };

      state.push(newTask);
      saveState();
      renderTaskCard(newTask);
      updateTaskCounts();

      input.value = '';
      form.classList.add('hidden');
      const container = form.closest('.add-task-container');
      container.querySelector('.add-task-btn').classList.remove('hidden');
      closePortalDropdown();

      announce(`Task "${title}" created.`);
    });
  });

  function renderTaskCard(task) {
    const list = document.getElementById(`list-${task.column}`);
    if (!list) return;

    const card = document.createElement('article');
    card.className = 'task-card';
    card.dataset.taskId = task.id;
    card.draggable = true;
    card.tabIndex = 0;
    restoreCardView(card, task);

    list.appendChild(card);
  }

  function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag));
  }

  function initBoard() {
    document.querySelectorAll('.task-list').forEach(list => list.innerHTML = '');
    state.forEach(renderTaskCard);
    updateTaskCounts();
  }

  initBoard();
});
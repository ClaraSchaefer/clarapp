import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import './App.css'

const storageKey = 'clarapp.tasks'

type TaskCategory = 'Uni' | 'Haushalt' | 'Freunde' | 'Sonstiges'
type DueDateFilter = 'all' | 'today' | 'week' | 'month'

const taskCategories: TaskCategory[] = [
  'Uni',
  'Haushalt',
  'Freunde',
  'Sonstiges',
]
const difficultyOptions = [1, 2, 3, 4, 5]
const plannedTimeOptions = [5, 10, 20, 30, 60]
const weekDays = [
  { label: 'Mo', value: 1 },
  { label: 'Di', value: 2 },
  { label: 'Mi', value: 3 },
  { label: 'Do', value: 4 },
  { label: 'Fr', value: 5 },
  { label: 'Sa', value: 6 },
  { label: 'So', value: 0 },
]

type TaskCompletion = {
  scheduledDate: string
  completedOn: string
}

type Task = {
  id: number
  title: string
  completed: boolean
  category: TaskCategory
  difficulty: number
  plannedMinutes: number | null
  dueDate: string | null
  repeatDays: number[] | null
  completionRecords: TaskCompletion[]
}

type Page = 'home' | 'tasks' | 'trackers' | 'game'

function loadTasks(): Task[] {
  try {
    const savedTasks = window.localStorage.getItem(storageKey)
    if (savedTasks === null) return []

    const parsedTasks: unknown = JSON.parse(savedTasks)
    if (!Array.isArray(parsedTasks)) return []

    return parsedTasks
      .map(normalizeTask)
      .filter((task): task is Task => task !== null)
  } catch {
    return []
  }
}

function normalizeTask(value: unknown): Task | null {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('id' in value) ||
    typeof value.id !== 'number' ||
    !('title' in value) ||
    typeof value.title !== 'string'
  ) {
    return null
  }

  const category =
    'category' in value && taskCategories.includes(value.category as TaskCategory)
      ? (value.category as TaskCategory)
      : 'Sonstiges'
  const difficulty =
    'difficulty' in value &&
    typeof value.difficulty === 'number' &&
    Number.isInteger(value.difficulty) &&
    value.difficulty >= 1 &&
    value.difficulty <= 5
      ? value.difficulty
      : 3
  const plannedMinutes =
    'plannedMinutes' in value &&
    typeof value.plannedMinutes === 'number' &&
    Number.isInteger(value.plannedMinutes) &&
    value.plannedMinutes > 0
      ? value.plannedMinutes
      : null
  const dueDate =
    'dueDate' in value &&
    typeof value.dueDate === 'string' &&
    !Number.isNaN(Date.parse(`${value.dueDate}T00:00:00`))
      ? value.dueDate
      : null
  const repeatDays =
    'repeatDays' in value && Array.isArray(value.repeatDays)
      ? [...new Set(value.repeatDays.filter(
          (day): day is number =>
            typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6,
        ))]
      : []
  const completionRecords =
    'completionRecords' in value && Array.isArray(value.completionRecords)
      ? value.completionRecords.flatMap((record): TaskCompletion[] => {
          if (
            typeof record !== 'object' ||
            record === null ||
            !('scheduledDate' in record) ||
            typeof record.scheduledDate !== 'string' ||
            !('completedOn' in record) ||
            typeof record.completedOn !== 'string'
          ) {
            return []
          }

          return [{ scheduledDate: record.scheduledDate, completedOn: record.completedOn }]
        })
      : []

  return {
    id: value.id,
    title: value.title,
    completed:
      'completed' in value && typeof value.completed === 'boolean'
        ? value.completed
        : false,
    category,
    difficulty,
    plannedMinutes,
    dueDate,
    repeatDays: repeatDays.length > 0 ? repeatDays : null,
    completionRecords,
  }
}

function parseTaskExport(value: unknown): Task[] | null {
  if (
    typeof value === 'object' &&
    value !== null &&
    'version' in value &&
    (value.version === 1 || value.version === 2 || value.version === 3) &&
    'tasks' in value &&
    Array.isArray(value.tasks)
  ) {
    const tasks = value.tasks.map(normalizeTask)
    return tasks.every((task) => task !== null)
      ? tasks.filter((task): task is Task => task !== null)
      : null
  }

  return null
}

function formatDueDate(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return new Intl.DateTimeFormat('de-DE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(year, month - 1, day))
}

function toLocalDateKey(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function taskCompletedOn(task: Task, dateKey: string) {
  if (task.repeatDays === null) return task.completed
  return task.completionRecords.some(
    (record) => record.scheduledDate === dateKey,
  )
}

function repeatDescription(days: number[] | null) {
  if (days === null) return ''
  if (days.length === 7) return 'Täglich'
  return weekDays
    .filter((day) => days.includes(day.value))
    .map((day) => day.label)
    .join(', ')
}

function App() {
  const [activePage, setActivePage] = useState<Page>('home')
  const [tasks, setTasks] = useState<Task[]>(loadTasks)
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [newTaskCategory, setNewTaskCategory] = useState<TaskCategory>('Sonstiges')
  const [newTaskDifficulty, setNewTaskDifficulty] = useState(3)
  const [newTaskPlannedMinutes, setNewTaskPlannedMinutes] = useState('')
  const [newTaskDueDate, setNewTaskDueDate] = useState('')
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false)
  const [isRecurringFormOpen, setIsRecurringFormOpen] = useState(false)
  const [recurringTitle, setRecurringTitle] = useState('')
  const [recurringCategory, setRecurringCategory] =
    useState<TaskCategory>('Sonstiges')
  const [recurringDifficulty, setRecurringDifficulty] = useState(3)
  const [recurringPlannedMinutes, setRecurringPlannedMinutes] = useState('')
  const [recurringDays, setRecurringDays] = useState<number[]>(
    weekDays.map((day) => day.value),
  )
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const [selectedCategories, setSelectedCategories] =
    useState<TaskCategory[]>(taskCategories)
  const [selectedDifficulties, setSelectedDifficulties] =
    useState<number[]>(difficultyOptions)
  const [maxPlannedMinutes, setMaxPlannedMinutes] = useState<number | null>(null)
  const [dueDateFilter, setDueDateFilter] = useState<DueDateFilter>('all')
  const [importMessage, setImportMessage] = useState('')
  const importInputRef = useRef<HTMLInputElement>(null)

  const now = new Date()
  const todayKey = toLocalDateKey(now)
  const todayWeekday = now.getDay()
  const startOfWeek = new Date(now)
  startOfWeek.setDate(now.getDate() - ((now.getDay() + 6) % 7))
  const endOfWeek = new Date(startOfWeek)
  endOfWeek.setDate(startOfWeek.getDate() + 6)
  const weekStartKey = toLocalDateKey(startOfWeek)
  const weekEndKey = toLocalDateKey(endOfWeek)
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`

  const tasksForToday = tasks.filter(
    (task) => task.repeatDays === null || task.repeatDays.includes(todayWeekday),
  )
  const recurringTasks = tasks.filter((task) => task.repeatDays !== null)

  const visibleTasks = tasksForToday.filter((task) => {
    if (!selectedCategories.includes(task.category)) return false
    if (!selectedDifficulties.includes(task.difficulty)) return false
    if (
      maxPlannedMinutes !== null &&
      (task.plannedMinutes === null || task.plannedMinutes > maxPlannedMinutes)
    ) {
      return false
    }

    const filterDueDate = task.repeatDays === null ? task.dueDate : todayKey
    if (dueDateFilter === 'today') {
      return filterDueDate !== null && filterDueDate <= todayKey
    }
    if (dueDateFilter === 'week') {
      return (
        filterDueDate !== null &&
        filterDueDate >= weekStartKey &&
        filterDueDate <= weekEndKey
      )
    }
    if (dueDateFilter === 'month') {
      return filterDueDate !== null && filterDueDate.startsWith(monthKey)
    }
    return true
  })

  useEffect(() => {
    window.localStorage.setItem(storageKey, JSON.stringify(tasks))
  }, [tasks])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmedTitle = newTaskTitle.trim()
    if (trimmedTitle.length === 0) return

    setTasks((currentTasks) => [
      ...currentTasks,
      {
        id: Date.now(),
        title: trimmedTitle,
        completed: false,
        category: newTaskCategory,
        difficulty: newTaskDifficulty,
        plannedMinutes:
          newTaskPlannedMinutes === '' ? null : Number(newTaskPlannedMinutes),
        dueDate: newTaskDueDate || null,
        repeatDays: null,
        completionRecords: [],
      },
    ])
    setNewTaskTitle('')
    setNewTaskCategory('Sonstiges')
    setNewTaskDifficulty(3)
    setNewTaskPlannedMinutes('')
    setNewTaskDueDate('')
    setIsTaskFormOpen(false)
  }

  function cancelTaskForm() {
    setNewTaskTitle('')
    setNewTaskCategory('Sonstiges')
    setNewTaskDifficulty(3)
    setNewTaskPlannedMinutes('')
    setNewTaskDueDate('')
    setIsTaskFormOpen(false)
  }

  function toggleTask(taskId: number) {
    setTasks((currentTasks) =>
      currentTasks.map((task) => {
        if (task.id !== taskId) return task
        if (task.repeatDays === null) {
          return { ...task, completed: !task.completed }
        }

        const alreadyComplete = taskCompletedOn(task, todayKey)
        return {
          ...task,
          completionRecords: alreadyComplete
            ? task.completionRecords.filter(
                (record) => record.scheduledDate !== todayKey,
              )
            : [
                ...task.completionRecords,
                { scheduledDate: todayKey, completedOn: todayKey },
              ],
        }
      }),
    )
  }

  function handleRecurringTaskSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedTitle = recurringTitle.trim()
    if (trimmedTitle.length === 0 || recurringDays.length === 0) return

    setTasks((currentTasks) => [
      ...currentTasks,
      {
        id: Date.now(),
        title: trimmedTitle,
        completed: false,
        category: recurringCategory,
        difficulty: recurringDifficulty,
        plannedMinutes:
          recurringPlannedMinutes === ''
            ? null
            : Number(recurringPlannedMinutes),
        dueDate: null,
        repeatDays: recurringDays,
        completionRecords: [],
      },
    ])
    setRecurringTitle('')
    setRecurringCategory('Sonstiges')
    setRecurringDifficulty(3)
    setRecurringPlannedMinutes('')
    setRecurringDays(weekDays.map((day) => day.value))
    setIsRecurringFormOpen(false)
  }

  function cancelRecurringTaskForm() {
    setRecurringTitle('')
    setRecurringCategory('Sonstiges')
    setRecurringDifficulty(3)
    setRecurringPlannedMinutes('')
    setRecurringDays(weekDays.map((day) => day.value))
    setIsRecurringFormOpen(false)
  }

  function deleteTask(taskId: number) {
    setTasks((currentTasks) =>
      currentTasks.filter((task) => task.id !== taskId),
    )
  }

  function saveTaskEdits(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingTask) return

    const trimmedTitle = editingTask.title.trim()
    if (trimmedTitle.length === 0) return

    setTasks((currentTasks) =>
      currentTasks.map((task) =>
        task.id === editingTask.id
          ? { ...editingTask, title: trimmedTitle }
          : task,
      ),
    )
    setEditingTask(null)
  }

  function exportTasks() {
    const exportData = {
      version: 3,
      exportedAt: new Date().toISOString(),
      tasks,
    }
    const file = new Blob([JSON.stringify(exportData, null, 2)], {
      type: 'application/json',
    })
    const downloadUrl = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = `clarapp-tasks-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
  }

  async function importTasks(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const files = Array.from(input.files ?? [])
    if (files.length === 0) return

    try {
      const importedFiles = await Promise.all(
        files.map(async (file): Promise<unknown> =>
          JSON.parse(await file.text()),
        ),
      )
      const parsedExports = importedFiles.map(parseTaskExport)
      if (parsedExports.some((tasks) => tasks === null)) {
        setImportMessage('Mindestens eine Datei ist kein gültiger ClarApp-Export.')
        return
      }

      const importedTasks = parsedExports.flatMap((tasks) => tasks ?? [])
      const firstNewId =
        Math.max(Date.now(), ...tasks.map((task) => task.id)) + 1
      const tasksToAdd = importedTasks.map((task, index) => ({
        ...task,
        id: firstNewId + index,
      }))

      setTasks((currentTasks) => [...currentTasks, ...tasksToAdd])
      setImportMessage(
        `${importedTasks.length} Aufgaben aus ${files.length} Datei(en) hinzugefügt.`,
      )
    } catch {
      setImportMessage('Die Datei konnte nicht gelesen werden.')
    } finally {
      input.value = ''
    }
  }

  return (
    <div className="app-layout">
      <header className="app-header">
        <button
          className="app-brand"
          type="button"
          onClick={() => setActivePage('home')}
        >
          ClarApp
        </button>
        <nav className="main-navigation" aria-label="Hauptnavigation">
          <button
            type="button"
            aria-current={activePage === 'home' ? 'page' : undefined}
            onClick={() => setActivePage('home')}
          >
            Home
          </button>
          <button
            type="button"
            aria-current={activePage === 'tasks' ? 'page' : undefined}
            onClick={() => setActivePage('tasks')}
          >
            To-dos
          </button>
          <button
            type="button"
            aria-current={activePage === 'trackers' ? 'page' : undefined}
            onClick={() => setActivePage('trackers')}
          >
            Tracker
          </button>
          <button
            type="button"
            aria-current={activePage === 'game' ? 'page' : undefined}
            onClick={() => setActivePage('game')}
          >
            Spielmodus
          </button>
        </nav>
      </header>

      <main className="app-shell">
        {activePage === 'home' && (
          <section className="task-card" aria-labelledby="home-title">
            <p className="eyebrow">Übersicht</p>
            <h1 id="home-title">Home</h1>
            <p className="intro">Dein Überblick für heute.</p>
            <div className="summary-grid">
              <article className="summary-card">
                <span>Offene Aufgaben</span>
                <strong>
                  {tasksForToday.filter((task) => !taskCompletedOn(task, todayKey)).length}
                </strong>
              </article>
              <article className="summary-card">
                <span>Erledigte Aufgaben</span>
                <strong>
                  {tasksForToday.filter((task) => taskCompletedOn(task, todayKey)).length}
                </strong>
              </article>
            </div>
            <section className="daily-preview" aria-labelledby="today-title">
              <h2 id="today-title">Heute wichtig</h2>
              <p>
                Fälligkeiten und Hinweise zu Trackern ergänzen wir, sobald die
                Aufgaben und Tracker diese Angaben haben.
              </p>
            </section>
          </section>
        )}

        {activePage === 'tasks' && (
          <section className="task-card" aria-labelledby="page-title">
            <p className="eyebrow">Mein Bereich</p>
            <h1 id="page-title">Meine Aufgaben</h1>
            <p className="intro">Was möchtest du heute erledigen?</p>

            {isTaskFormOpen ? (
              <form className="task-form" onSubmit={handleSubmit}>
                <label htmlFor="new-task">Aufgabe</label>
                <div className="form-controls">
                  <input
                    id="new-task"
                    type="text"
                    value={newTaskTitle}
                    onChange={(event) => setNewTaskTitle(event.target.value)}
                    placeholder="Zum Beispiel: eine Pause machen"
                    maxLength={120}
                    required
                    autoFocus
                  />
                </div>
                <div className="task-details-form">
                  <label htmlFor="new-task-category">
                    Kategorie
                    <select
                      id="new-task-category"
                      value={newTaskCategory}
                      onChange={(event) =>
                        setNewTaskCategory(event.target.value as TaskCategory)
                      }
                    >
                      <option value="Uni">Uni</option>
                      <option value="Haushalt">Haushalt</option>
                      <option value="Freunde">Freunde</option>
                      <option value="Sonstiges">Sonstiges</option>
                    </select>
                  </label>
                  <label htmlFor="new-task-difficulty">
                    Schwierigkeit (1–5)
                    <select
                      id="new-task-difficulty"
                      value={newTaskDifficulty}
                      onChange={(event) =>
                        setNewTaskDifficulty(Number(event.target.value))
                      }
                    >
                      <option value={1}>1 – leicht</option>
                      <option value={2}>2</option>
                      <option value={3}>3 – mittel</option>
                      <option value={4}>4</option>
                      <option value={5}>5 – schwer</option>
                    </select>
                  </label>
                  <label htmlFor="new-task-time">
                    Geplante Zeit (Minuten, optional)
                    <input
                      id="new-task-time"
                      type="number"
                      min={1}
                      step={1}
                      value={newTaskPlannedMinutes}
                      onChange={(event) =>
                        setNewTaskPlannedMinutes(event.target.value)
                      }
                      placeholder="Zum Beispiel: 30"
                    />
                  </label>
                  <label htmlFor="new-task-due-date">
                    Fällig am (optional)
                    <input
                      id="new-task-due-date"
                      type="date"
                      value={newTaskDueDate}
                      onChange={(event) => setNewTaskDueDate(event.target.value)}
                    />
                  </label>
                </div>
                <div className="task-form-actions">
                  <button type="submit">Aufgabe speichern</button>
                  <button
                    className="cancel-button"
                    type="button"
                    onClick={cancelTaskForm}
                  >
                    Abbrechen
                  </button>
                </div>
              </form>
            ) : (
              <button
                className="new-task-button"
                type="button"
                onClick={() => setIsTaskFormOpen(true)}
              >
                Aufgabe hinzufügen
              </button>
            )}

            <section className="task-section" aria-labelledby="task-list-title">
              <div className="task-heading">
                <h2 id="task-list-title">Aufgaben</h2>
                <div className="data-actions">
                  <button
                    className="export-button"
                    type="button"
                    aria-expanded={isFilterOpen}
                    aria-controls="task-filter-panel"
                    onClick={() => setIsFilterOpen((isOpen) => !isOpen)}
                  >
                    Filtern
                  </button>
                  <button
                    className="export-button"
                    type="button"
                    onClick={exportTasks}
                    disabled={tasks.length === 0}
                  >
                    Exportieren
                  </button>
                  <button
                    className="export-button"
                    type="button"
                    onClick={() => importInputRef.current?.click()}
                  >
                    Importieren / kombinieren
                  </button>
                  <input
                    ref={importInputRef}
                    className="file-input"
                    type="file"
                    accept=".json,application/json"
                    multiple
                    onChange={importTasks}
                    aria-label="ClarApp-Sicherungsdatei auswählen"
                  />
                </div>
              </div>
              <div id="task-filter-panel" hidden={!isFilterOpen}>
                <section className="filter-panel" aria-label="Aufgabenfilter">
                    <fieldset className="filter-group">
                    <legend>Kategorie</legend>
                    <label
                      className={`filter-option${selectedCategories.length === taskCategories.length ? ' is-selected' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={selectedCategories.length === taskCategories.length}
                        onChange={() =>
                          setSelectedCategories((currentCategories) =>
                            currentCategories.length === taskCategories.length
                              ? []
                              : taskCategories,
                          )
                        }
                      />
                      Alle
                    </label>
                    {taskCategories.map((category) => (
                      <label
                        className={`filter-option${selectedCategories.includes(category) ? ' is-selected' : ''}`}
                        key={category}
                      >
                        <input
                          type="checkbox"
                          checked={selectedCategories.includes(category)}
                          onChange={() =>
                            setSelectedCategories((currentCategories) =>
                              currentCategories.includes(category)
                                ? currentCategories.filter(
                                    (currentCategory) =>
                                      currentCategory !== category,
                                  )
                                : [...currentCategories, category],
                            )
                          }
                        />
                        {category}
                      </label>
                    ))}
                    </fieldset>

                    <fieldset className="filter-group">
                    <legend>Schwierigkeit</legend>
                    <label
                      className={`filter-option${selectedDifficulties.length === difficultyOptions.length ? ' is-selected' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={selectedDifficulties.length === difficultyOptions.length}
                        onChange={() =>
                          setSelectedDifficulties((currentDifficulties) =>
                            currentDifficulties.length === difficultyOptions.length
                              ? []
                              : difficultyOptions,
                          )
                        }
                      />
                      Alle
                    </label>
                    {difficultyOptions.map((difficulty) => (
                      <label
                        className={`filter-option${selectedDifficulties.includes(difficulty) ? ' is-selected' : ''}`}
                        key={difficulty}
                      >
                        <input
                          type="checkbox"
                          checked={selectedDifficulties.includes(difficulty)}
                          onChange={() =>
                            setSelectedDifficulties((currentDifficulties) =>
                              currentDifficulties.includes(difficulty)
                                ? currentDifficulties.filter(
                                    (currentDifficulty) =>
                                      currentDifficulty !== difficulty,
                                  )
                                : [...currentDifficulties, difficulty],
                            )
                          }
                        />
                        {difficulty}
                      </label>
                    ))}
                    </fieldset>

                    <fieldset className="filter-group">
                    <legend>Zeit</legend>
                    <label
                      className={`filter-option${maxPlannedMinutes === null ? ' is-selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name="planned-time-filter"
                        checked={maxPlannedMinutes === null}
                        onChange={() => setMaxPlannedMinutes(null)}
                      />
                      Egal
                    </label>
                    {plannedTimeOptions.map((minutes) => (
                      <label
                        className={`filter-option${maxPlannedMinutes === minutes ? ' is-selected' : ''}`}
                        key={minutes}
                      >
                        <input
                          type="radio"
                          name="planned-time-filter"
                          checked={maxPlannedMinutes === minutes}
                          onChange={() => setMaxPlannedMinutes(minutes)}
                        />
                        Bis {minutes} Minuten
                      </label>
                    ))}
                    </fieldset>

                    <fieldset className="filter-group">
                    <legend>Fällig</legend>
                    <label
                      className={`filter-option${dueDateFilter === 'today' ? ' is-selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name="due-date-filter"
                        checked={dueDateFilter === 'today'}
                        onChange={() => setDueDateFilter('today')}
                      />
                      Bis heute
                    </label>
                    <label
                      className={`filter-option${dueDateFilter === 'week' ? ' is-selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name="due-date-filter"
                        checked={dueDateFilter === 'week'}
                        onChange={() => setDueDateFilter('week')}
                      />
                      Diese Woche
                    </label>
                    <label
                      className={`filter-option${dueDateFilter === 'month' ? ' is-selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name="due-date-filter"
                        checked={dueDateFilter === 'month'}
                        onChange={() => setDueDateFilter('month')}
                      />
                      Dieser Monat
                    </label>
                    <label
                      className={`filter-option${dueDateFilter === 'all' ? ' is-selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name="due-date-filter"
                        checked={dueDateFilter === 'all'}
                        onChange={() => setDueDateFilter('all')}
                      />
                      Alle
                    </label>
                    </fieldset>
                </section>
                <p className="filter-note">
                  Bei Zeitlimits werden Aufgaben ohne Zeitangabe ausgeblendet.
                  „Bis heute“ schließt überfällige Aufgaben ein.
                </p>
              </div>
              <p className="import-help">
                Du kannst eine oder mehrere Sicherungsdateien auswählen.
                Importierte Aufgaben werden hinzugefügt; vorhandene bleiben
                erhalten.
              </p>
              {importMessage && (
                <p className="import-message" role="status">
                  {importMessage}
                </p>
              )}
              {tasks.length === 0 ? (
                <p className="empty-state">
                  Noch keine Aufgaben. Füge eine hinzu.
                </p>
              ) : visibleTasks.length === 0 ? (
                <p className="empty-state">
                  Keine Aufgaben passen zu diesen Filtern.
                </p>
              ) : (
                <ul className="task-list">
                  {visibleTasks.map((task) => (
                    <li
                      className="task-row"
                      key={task.id}
                      data-category={task.category}
                      data-difficulty={task.difficulty}
                    >
                      {editingTask?.id === task.id ? (
                        <form
                          className="task-edit-form"
                          onSubmit={saveTaskEdits}
                        >
                          <label className="edit-title-label">
                            Aufgabentitel
                            <input
                              type="text"
                              value={editingTask.title}
                              onChange={(event) =>
                                setEditingTask({
                                  ...editingTask,
                                  title: event.target.value,
                                })
                              }
                              maxLength={120}
                              required
                              autoFocus
                            />
                          </label>
                          <div className="task-details-form">
                            <label>
                              Kategorie
                              <select
                                value={editingTask.category}
                                onChange={(event) =>
                                  setEditingTask({
                                    ...editingTask,
                                    category: event.target.value as TaskCategory,
                                  })
                                }
                              >
                                <option value="Uni">Uni</option>
                                <option value="Haushalt">Haushalt</option>
                                <option value="Freunde">Freunde</option>
                                <option value="Sonstiges">Sonstiges</option>
                              </select>
                            </label>
                            <label>
                              Schwierigkeit (1–5)
                              <select
                                value={editingTask.difficulty}
                                onChange={(event) =>
                                  setEditingTask({
                                    ...editingTask,
                                    difficulty: Number(event.target.value),
                                  })
                                }
                              >
                                <option value={1}>1 – leicht</option>
                                <option value={2}>2</option>
                                <option value={3}>3 – mittel</option>
                                <option value={4}>4</option>
                                <option value={5}>5 – schwer</option>
                              </select>
                            </label>
                            <label>
                              Geplante Zeit (Minuten)
                              <input
                                type="number"
                                min={1}
                                step={1}
                                value={editingTask.plannedMinutes ?? ''}
                                onChange={(event) =>
                                  setEditingTask({
                                    ...editingTask,
                                    plannedMinutes:
                                      event.target.value === ''
                                        ? null
                                        : Number(event.target.value),
                                  })
                                }
                                placeholder="Optional"
                              />
                            </label>
                            <label>
                              Fällig am
                              <input
                                type="date"
                                value={editingTask.dueDate ?? ''}
                                onChange={(event) =>
                                  setEditingTask({
                                    ...editingTask,
                                    dueDate: event.target.value || null,
                                  })
                                }
                              />
                            </label>
                          </div>
                          <div className="task-form-actions">
                            <button type="submit">Änderungen speichern</button>
                            <button
                              className="cancel-button"
                              type="button"
                              onClick={() => setEditingTask(null)}
                            >
                              Abbrechen
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="task-content">
                            <label className="task-label">
                              <input
                                type="checkbox"
                                checked={taskCompletedOn(task, todayKey)}
                                onChange={() => toggleTask(task.id)}
                              />
                              <span
                                className={task.completed ? 'is-completed' : ''}
                              >
                                {task.title}
                              </span>
                            </label>
                            <div className="task-meta">
                              <span>{task.category}</span>
                              <span>Schwierigkeit {task.difficulty}/5</span>
                              {task.repeatDays !== null && (
                                <span>{repeatDescription(task.repeatDays)}</span>
                              )}
                              {task.plannedMinutes !== null && (
                                <span>{task.plannedMinutes} Min</span>
                              )}
                              {task.dueDate !== null && (
                                <span>Fällig {formatDueDate(task.dueDate)}</span>
                              )}
                            </div>
                          </div>
                          <div className="task-actions">
                            <button
                              className="edit-button"
                              type="button"
                              onClick={() => setEditingTask({ ...task })}
                            >
                              Bearbeiten
                            </button>
                            <button
                              className="delete-button"
                              type="button"
                              onClick={() => deleteTask(task.id)}
                              aria-label={`Aufgabe "${task.title}" löschen`}
                            >
                              Löschen
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </section>
        )}

        {activePage === 'trackers' && (
          <section className="task-card" aria-labelledby="tracker-title">
            <p className="eyebrow">Deine Entwicklung</p>
            <h1 id="tracker-title">Tracker</h1>
            <p className="intro">
              Lege wiederkehrende Aufgaben an. Sie erscheinen in To-dos nur an
              den ausgewählten Tagen.
            </p>

            {!isRecurringFormOpen ? (
              <button
                className="new-task-button"
                type="button"
                onClick={() => setIsRecurringFormOpen(true)}
              >
                Wiederkehrende Aufgabe hinzufügen
              </button>
            ) : (
              <form
                className="recurring-task-form"
                onSubmit={handleRecurringTaskSubmit}
              >
                <label className="edit-title-label" htmlFor="recurring-title">
                  Aufgabe
                  <input
                    id="recurring-title"
                    type="text"
                    value={recurringTitle}
                    onChange={(event) => setRecurringTitle(event.target.value)}
                    placeholder="Zum Beispiel: Dehnen"
                    maxLength={120}
                    required
                    autoFocus
                  />
                </label>
                <div className="task-details-form">
                  <label htmlFor="recurring-category">
                    Kategorie
                    <select
                      id="recurring-category"
                      value={recurringCategory}
                      onChange={(event) =>
                        setRecurringCategory(event.target.value as TaskCategory)
                      }
                    >
                      <option value="Uni">Uni</option>
                      <option value="Haushalt">Haushalt</option>
                      <option value="Freunde">Freunde</option>
                      <option value="Sonstiges">Sonstiges</option>
                    </select>
                  </label>
                  <label htmlFor="recurring-difficulty">
                    Schwierigkeit (1–5)
                    <select
                      id="recurring-difficulty"
                      value={recurringDifficulty}
                      onChange={(event) =>
                        setRecurringDifficulty(Number(event.target.value))
                      }
                    >
                      <option value={1}>1 – leicht</option>
                      <option value={2}>2</option>
                      <option value={3}>3 – mittel</option>
                      <option value={4}>4</option>
                      <option value={5}>5 – schwer</option>
                    </select>
                  </label>
                  <label htmlFor="recurring-time">
                    Geplante Zeit (Minuten, optional)
                    <input
                      id="recurring-time"
                      type="number"
                      min={1}
                      step={1}
                      value={recurringPlannedMinutes}
                      onChange={(event) =>
                        setRecurringPlannedMinutes(event.target.value)
                      }
                      placeholder="Zum Beispiel: 30"
                    />
                  </label>
                </div>
                <fieldset className="recurrence-days">
                  <legend>Wiederholen an</legend>
                  <div className="weekday-options">
                    {weekDays.map((day) => (
                      <label
                        className={`filter-option${recurringDays.includes(day.value) ? ' is-selected' : ''}`}
                        key={day.value}
                      >
                        <input
                          type="checkbox"
                          checked={recurringDays.includes(day.value)}
                          onChange={() =>
                            setRecurringDays((currentDays) =>
                              currentDays.includes(day.value)
                                ? currentDays.filter((value) => value !== day.value)
                                : [...currentDays, day.value],
                            )
                          }
                        />
                        {day.label}
                      </label>
                    ))}
                  </div>
                  <p className="filter-note">
                    Alle Tage ausgewählt bedeutet täglich.
                  </p>
                </fieldset>
                {recurringDays.length === 0 && (
                  <p className="import-message" role="alert">
                    Wähle mindestens einen Wochentag aus.
                  </p>
                )}
                <div className="task-form-actions">
                  <button type="submit" disabled={recurringDays.length === 0}>
                    Aufgabe speichern
                  </button>
                  <button
                    className="cancel-button"
                    type="button"
                    onClick={cancelRecurringTaskForm}
                  >
                    Abbrechen
                  </button>
                </div>
              </form>
            )}

            <section className="task-section" aria-labelledby="recurring-list-title">
              <h2 id="recurring-list-title">Wiederkehrende Aufgaben</h2>
              {recurringTasks.length === 0 ? (
                <p className="empty-state">Noch keine wiederkehrenden Aufgaben.</p>
              ) : (
                <ul className="task-list">
                  {recurringTasks.map((task) => (
                    <li
                      className="task-row"
                      key={task.id}
                      data-category={task.category}
                      data-difficulty={task.difficulty}
                    >
                      <div className="task-content">
                        <strong>{task.title}</strong>
                        <div className="task-meta">
                          <span>{task.category}</span>
                          <span>{repeatDescription(task.repeatDays)}</span>
                          <span>Schwierigkeit {task.difficulty}/5</span>
                          {task.plannedMinutes !== null && (
                            <span>{task.plannedMinutes} Min</span>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="filter-note">
                Die Wochenübersicht mit Trackerwerten und Erledigungsfarben
                kommt als nächster Schritt.
              </p>
            </section>
          </section>
        )}

        {activePage === 'game' && (
          <section className="task-card" aria-labelledby="game-title">
            <p className="eyebrow">Motivation</p>
            <h1 id="game-title">Spielmodus</h1>
            <p className="intro">
              Wähle später Aufgaben per Zufall aus oder tritt gegen sie an.
            </p>
            <p className="empty-state">
              Der Spielmodus kommt in einem späteren Schritt.
            </p>
          </section>
        )}
      </main>
    </div>
  )
}

export default App

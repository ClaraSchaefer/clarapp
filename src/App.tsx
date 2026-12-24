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

type Task = {
  id: number
  title: string
  completed: boolean
  category: TaskCategory
  difficulty: number
  plannedMinutes: number | null
  dueDate: string | null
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

  const categories: TaskCategory[] = ['Uni', 'Haushalt', 'Freunde', 'Sonstiges']
  const category =
    'category' in value && categories.includes(value.category as TaskCategory)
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
  }
}

function parseTaskExport(value: unknown): Task[] | null {
  if (
    typeof value === 'object' &&
    value !== null &&
    'version' in value &&
    (value.version === 1 || value.version === 2) &&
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

function App() {
  const [activePage, setActivePage] = useState<Page>('home')
  const [tasks, setTasks] = useState<Task[]>(loadTasks)
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [newTaskCategory, setNewTaskCategory] = useState<TaskCategory>('Sonstiges')
  const [newTaskDifficulty, setNewTaskDifficulty] = useState(3)
  const [newTaskPlannedMinutes, setNewTaskPlannedMinutes] = useState('')
  const [newTaskDueDate, setNewTaskDueDate] = useState('')
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [importMessage, setImportMessage] = useState('')
  const importInputRef = useRef<HTMLInputElement>(null)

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
      currentTasks.map((task) =>
        task.id === taskId ? { ...task, completed: !task.completed } : task,
      ),
    )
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
      version: 2,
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
                <strong>{tasks.filter((task) => !task.completed).length}</strong>
              </article>
              <article className="summary-card">
                <span>Erledigte Aufgaben</span>
                <strong>{tasks.filter((task) => task.completed).length}</strong>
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
              ) : (
                <ul className="task-list">
                  {tasks.map((task) => (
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
                                checked={task.completed}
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
              Hier entstehen später deine Tracker, Check-ins und Statistiken.
            </p>
            <p className="empty-state">
              Noch keine Tracker angelegt.
            </p>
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

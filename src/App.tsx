import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import './App.css'

const storageKey = 'clarapp.tasks'

type Task = {
  id: number
  title: string
  completed: boolean
}

type Page = 'home' | 'tasks' | 'trackers' | 'game'

function loadTasks(): Task[] {
  try {
    const savedTasks = window.localStorage.getItem(storageKey)
    if (savedTasks === null) return []

    const parsedTasks: unknown = JSON.parse(savedTasks)
    if (!Array.isArray(parsedTasks)) return []

    return parsedTasks.flatMap((task): Task[] => {
      if (
        typeof task !== 'object' ||
        task === null ||
        !('id' in task) ||
        typeof task.id !== 'number' ||
        !('title' in task) ||
        typeof task.title !== 'string'
      ) {
        return []
      }

      return [
        {
          id: task.id,
          title: task.title,
          completed:
            'completed' in task && typeof task.completed === 'boolean'
              ? task.completed
              : false,
        },
      ]
    })
  } catch {
    return []
  }
}

function isTask(value: unknown): value is Task {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'number' &&
    'title' in value &&
    typeof value.title === 'string' &&
    'completed' in value &&
    typeof value.completed === 'boolean'
  )
}

function isTaskExport(value: unknown): value is { version: 1; tasks: Task[] } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'version' in value &&
    value.version === 1 &&
    'tasks' in value &&
    Array.isArray(value.tasks) &&
    value.tasks.every(isTask)
  )
}

function App() {
  const [activePage, setActivePage] = useState<Page>('home')
  const [tasks, setTasks] = useState<Task[]>(loadTasks)
  const [newTaskTitle, setNewTaskTitle] = useState('')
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
      { id: Date.now(), title: trimmedTitle, completed: false },
    ])
    setNewTaskTitle('')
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

  function exportTasks() {
    const exportData = {
      version: 1,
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
      const importedData = await Promise.all(
        files.map(async (file): Promise<unknown> =>
          JSON.parse(await file.text()),
        ),
      )
      if (!importedData.every(isTaskExport)) {
        setImportMessage('Mindestens eine Datei ist kein gültiger ClarApp-Export.')
        return
      }

      const importedTasks = importedData.flatMap((data) => data.tasks)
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

            <form className="task-form" onSubmit={handleSubmit}>
              <label htmlFor="new-task">Neue Aufgabe</label>
              <div className="form-controls">
                <input
                  id="new-task"
                  type="text"
                  value={newTaskTitle}
                  onChange={(event) => setNewTaskTitle(event.target.value)}
                  placeholder="Zum Beispiel: eine Pause machen"
                  maxLength={120}
                  required
                />
                <button type="submit">Hinzufügen</button>
              </div>
            </form>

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
                    <li className="task-row" key={task.id}>
                      <label className="task-label">
                        <input
                          type="checkbox"
                          checked={task.completed}
                          onChange={() => toggleTask(task.id)}
                        />
                        <span className={task.completed ? 'is-completed' : ''}>
                          {task.title}
                        </span>
                      </label>
                      <button
                        className="delete-button"
                        type="button"
                        onClick={() => deleteTask(task.id)}
                        aria-label={`Aufgabe "${task.title}" löschen`}
                      >
                        Löschen
                      </button>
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

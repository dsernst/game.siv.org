import { useState } from 'react'
import { Login } from '@/app/Login'
import { initial, LOCKED_NAME } from '@/lib/game'
import { field, focus, primary } from '@/lib/styles'

// Login switches the player id, so reload to re-read it and get recognized in the room
const reload = () => location.reload()

export function JoinScreen({
  room,
  names,
  onJoin,
}: {
  room: string
  names: string[]
  // Resolves to an error message, if the join failed
  onJoin: (name: string) => Promise<string | undefined>
}) {
  const [error, setError] = useState('')
  const join = async (name: string) => setError((await onJoin(name)) ?? '')

  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-6">
      <p className="mb-4 border-b border-line pb-4 text-sm/6 text-pretty text-muted">
        A game about reading the room. Think you know how this group really feels? Find out.
      </p>
      <div className="space-y-1">
        <p className="text-sm text-muted">
          Joining room <span className="font-mono">{room}</span>
        </p>
        <h1 className="text-xl font-semibold tracking-tight">What should we call you?</h1>
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const name = (e.currentTarget.elements.namedItem('name') as HTMLInputElement).value.trim()
          if (name) join(name)
        }}
      >
        <input name="name" placeholder="Your name" autoFocus className={field} />
        <button className={primary}>Join</button>
      </form>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {/* Not inside the form above: Login is a form too */}
      {error === LOCKED_NAME && <Login onLinked={reload} />}

      {names.length ? (
        <div className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
          Already here:
          {names.map((name, i) => (
            <button
              type="button"
              key={i}
              onClick={() => join(name)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-subtle py-0.5 pr-2.5 pl-0.5 text-fg transition hover:opacity-80 ${focus}`}
            >
              <span
                aria-hidden
                className="grid size-5 place-items-center rounded-full bg-accent-soft text-[10px] font-semibold uppercase"
              >
                {initial(name)}
              </span>
              {name}
            </button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted">No one’s here yet. You’re first!</p>
      )}
    </div>
  )
}

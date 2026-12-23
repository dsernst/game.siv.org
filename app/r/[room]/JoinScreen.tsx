import { field, focus, primary } from '@/lib/styles'

export function JoinScreen({
  room,
  names,
  onJoin,
}: {
  room: string
  names: string[]
  onJoin: (name: string) => void
}) {
  return (
    <form
      className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-6"
      onSubmit={(e) => {
        e.preventDefault()
        const name = (e.currentTarget.elements.namedItem('name') as HTMLInputElement).value.trim()
        if (name) onJoin(name)
      }}
    >
      <p className="mb-4 border-b border-line pb-4 text-sm/6 text-pretty text-muted">
        A game about reading the room. Think you know what this group really thinks? Find out.
      </p>
      <div className="space-y-1">
        <p className="text-sm text-muted">
          Joining room <span className="font-mono">{room}</span>
        </p>
        <h1 className="text-xl font-semibold tracking-tight">What should we call you?</h1>
      </div>
      <div className="flex gap-2">
        <input name="name" placeholder="Your name" autoFocus className={field} />
        <button className={primary}>Join</button>
      </div>
      {names.length ? (
        <div className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
          Already here:
          {names.map((name, i) => (
            <button
              type="button"
              key={i}
              onClick={() => onJoin(name)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-subtle py-0.5 pr-2.5 pl-0.5 text-fg transition hover:opacity-80 ${focus}`}
            >
              <span
                aria-hidden
                className="grid size-5 place-items-center rounded-full bg-accent-soft text-[10px] font-semibold uppercase"
              >
                {name.slice(0, 1)}
              </span>
              {name}
            </button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted">No one’s here yet. You’re first!</p>
      )}
    </form>
  )
}

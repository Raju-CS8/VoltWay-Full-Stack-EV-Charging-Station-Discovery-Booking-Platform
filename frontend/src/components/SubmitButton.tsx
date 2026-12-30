interface SubmitButtonProps {
  pending: boolean
  label: string
  pendingLabel: string
}

/** Shows a spinner and blocks a second click while a form is being sent. */
export function SubmitButton({ pending, label, pendingLabel }: SubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 font-semibold text-on-primary transition-opacity disabled:opacity-60"
    >
      {pending && (
        <span
          aria-hidden="true"
          className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      )}
      {pending ? pendingLabel : label}
    </button>
  )
}
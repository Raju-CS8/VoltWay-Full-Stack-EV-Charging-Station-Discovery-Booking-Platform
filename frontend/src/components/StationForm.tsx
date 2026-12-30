import { useState, type ComponentProps } from 'react'
import { ApiError } from '../api/client'
import type { Station, StationInput } from '../api/stations'
import { FormField } from './FormField'
import { SubmitButton } from './SubmitButton'

interface StationFormProps {
  /** Present when editing an existing station. */
  station?: Station
  onSave: (input: StationInput) => Promise<void>
}

export function StationForm({ station, onSave }: StationFormProps) {
  const [error, setError] = useState<ApiError | null>(null)
  const [saving, setSaving] = useState(false)

  const handleSubmit: ComponentProps<'form'>['onSubmit'] = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name))
    setSaving(true)
    setError(null)
    try {
      await onSave({
        name: text('name'),
        address: text('address'),
        latitude: Number(text('latitude')),
        longitude: Number(text('longitude')),
        opens_at: text('opens_at'),
        closes_at: text('closes_at'),
      })
    } catch (cause) {
      setError(cause instanceof ApiError ? cause : new ApiError(0))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <p role="alert" className="rounded-lg border border-danger px-3 py-2 text-sm text-danger">
          {error.message}
        </p>
      )}

      <FormField
        label="Station name"
        name="name"
        defaultValue={station?.name}
        maxLength={120}
        required
        error={error?.fields.name}
      />
      <FormField
        label="Address"
        name="address"
        defaultValue={station?.address}
        maxLength={300}
        required
        error={error?.fields.address}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Latitude"
          name="latitude"
          type="number"
          step="any"
          min={-90}
          max={90}
          defaultValue={station?.latitude}
          required
          error={error?.fields.latitude}
        />
        <FormField
          label="Longitude"
          name="longitude"
          type="number"
          step="any"
          min={-180}
          max={180}
          defaultValue={station?.longitude}
          required
          error={error?.fields.longitude}
        />
        <FormField
          label="Opens at"
          name="opens_at"
          type="time"
          defaultValue={station?.opens_at.slice(0, 5)}
          required
          error={error?.fields.opens_at}
        />
        <FormField
          label="Closes at"
          name="closes_at"
          type="time"
          defaultValue={station?.closes_at.slice(0, 5)}
          required
          error={error?.fields.closes_at}
        />
      </div>
      <p className="text-sm text-muted">Use the same opening and closing time for 24 hours.</p>

      <SubmitButton
        pending={saving}
        label={station ? 'Save changes' : 'Submit for approval'}
        pendingLabel="Saving…"
      />
    </form>
  )
}
import { useState, type ComponentProps } from 'react'
import { ApiError } from '../api/client'
import type { Charger, ChargerInput, ConnectorType } from '../api/stations'
import { FormField } from './FormField'
import { SubmitButton } from './SubmitButton'

const CONNECTORS: Record<ConnectorType, string> = {
  TYPE2: 'Type 2',
  CCS2: 'CCS2',
  CHADEMO: 'CHAdeMO',
}

interface ChargerFormProps {
  /** Present when editing an existing charger. */
  charger?: Charger
  onSave: (input: ChargerInput) => Promise<void>
}

export function ChargerForm({ charger, onSave }: ChargerFormProps) {
  const [error, setError] = useState<ApiError | null>(null)
  const [saving, setSaving] = useState(false)

  const handleSubmit: ComponentProps<'form'>['onSubmit'] = async (event) => {
    event.preventDefault()
    const element = event.currentTarget
    const form = new FormData(element)
    setSaving(true)
    setError(null)
    try {
      await onSave({
        label: String(form.get('label')),
        connector: String(form.get('connector')) as ConnectorType,
        power_kw: Number(form.get('power_kw')),
        price_paise_per_kwh: Math.round(Number(form.get('price_rupees')) * 100),
        out_of_service: form.has('out_of_service'),
      })
      // Clear the "add" form; an edit form keeps the saved values.
      if (!charger) element.reset()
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
        label="Charger label"
        name="label"
        placeholder="Charger 1"
        defaultValue={charger?.label}
        maxLength={40}
        required
        error={error?.fields.label}
      />

      <label className="block space-y-1">
        <span className="block font-medium">Connector</span>
        <select
          name="connector"
          defaultValue={charger?.connector}
          className="w-full rounded-lg border border-border bg-card px-3 py-2"
        >
          {Object.entries(CONNECTORS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Power (kW)"
          name="power_kw"
          type="number"
          step="0.1"
          min={0.1}
          max={1000}
          defaultValue={charger?.power_kw}
          required
          error={error?.fields.power_kw}
        />
        <FormField
          label="Price per kWh (₹)"
          name="price_rupees"
          type="number"
          step="0.01"
          min={0}
          max={1000}
          defaultValue={charger && charger.price_paise_per_kwh / 100}
          required
          error={error?.fields.price_paise_per_kwh}
        />
      </div>

      <label className="flex items-center gap-2">
        <input type="checkbox" name="out_of_service" defaultChecked={charger?.out_of_service} />
        Out of service
      </label>

      <SubmitButton
        pending={saving}
        label={charger ? 'Save charger' : 'Add charger'}
        pendingLabel="Saving…"
      />
    </form>
  )
}
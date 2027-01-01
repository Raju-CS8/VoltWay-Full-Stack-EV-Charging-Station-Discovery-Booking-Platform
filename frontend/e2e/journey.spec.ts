import { expect, test } from '@playwright/test'

// Account details come from the terminal, so no password is stored in the code.
const email = process.env.E2E_EMAIL ?? ''
const password = process.env.E2E_PASSWORD ?? ''
const station = process.env.E2E_STATION ?? 'Test Station'

test('a logged-out visitor is sent to login', async ({ page }) => {
  await page.goto('/explore')

  await expect(page.getByRole('heading', { name: 'Log in to ChargeSlot' })).toBeVisible()
})

test('a driver books a slot and cancels it', async ({ page }) => {
  test.skip(!email || !password, 'Set E2E_EMAIL and E2E_PASSWORD')
  page.on('dialog', (dialog) => dialog.accept())

  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByRole('heading', { name: 'Explore stations' })).toBeVisible()

  await page.getByRole('button', { name: new RegExp(station) }).first().click()
  await page.getByRole('link', { name: 'View details' }).click()
  await page.getByRole('link', { name: 'Book', exact: true }).first().click()

  // Tomorrow, so the slot can still be cancelled.
  await page.getByLabel('Date').selectOption({ index: 1 })
  await page.getByRole('button', { name: /^\d{2}:\d{2}$/, disabled: false }).first().click()
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('heading', { name: 'Booking confirmed' })).toBeVisible()
  const code = await page.locator('p.tracking-widest').innerText()

  await page.getByRole('link', { name: 'View my bookings' }).click()
  const booking = page.getByRole('listitem').filter({ hasText: code })
  await booking.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Past' }).click()
  await expect(booking).toContainText('CANCELLED')
})
import { test, expect } from '@playwright/test'
import { BRAND } from '../src/lib/config/brand'

// storageState from playwright.config handles staff auth

test.describe('Navigation — admin pages load', () => {
  test('dashboard loads', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(new RegExp(BRAND.shortName))
  })

  test('residents list loads', async ({ page }) => {
    await page.goto('/residents')
    await expect(page.getByRole('heading', { level: 1, name: /Klient\*innen/i })).toBeVisible({
      timeout: 30_000,
    })
  })

  test('housing list loads', async ({ page }) => {
    await page.goto('/housing')
    await expect(page.getByRole('heading', { level: 1, name: /Unterkünfte/i })).toBeVisible({
      timeout: 30_000,
    })
  })

  test('incidents list loads', async ({ page }) => {
    await page.goto('/incidents')
    await expect(page.getByRole('heading', { level: 1, name: /Vorfälle/i })).toBeVisible({
      timeout: 30_000,
    })
  })

  test('placements list loads', async ({ page }) => {
    await page.goto('/placements')
    await expect(page.getByRole('heading', { level: 1, name: /Belegung/i })).toBeVisible({
      timeout: 30_000,
    })
  })

  test('matching page loads', async ({ page }) => {
    await page.goto('/matching')
    await expect(page.getByRole('heading', { level: 1, name: /Zimmer finden/i })).toBeVisible({
      timeout: 30_000,
    })
  })

  test('maintenance page loads', async ({ page }) => {
    await page.goto('/maintenance')
    await expect(page.getByRole('heading', { level: 1, name: /Reparaturen/i })).toBeVisible({
      timeout: 30_000,
    })
  })
})

import { expect, test, vi } from 'vitest'
import { pickPhoto } from './camera.ts'
import { fitPixels, smallEnough } from './photo.ts'

const KB = 1024
const blob = (size: number) => new Blob([new Uint8Array(size)])

test('shrinks by pixels, keeping the shape and never enlarging', () => {
  expect(fitPixels(4000, 4000, 4_000_000)).toEqual({ width: 2000, height: 2000 })
  expect(fitPixels(2000, 8000, 4_000_000)).toEqual({ width: 1000, height: 4000 })
  expect(fitPixels(300, 400, 4_000_000)).toEqual({ width: 300, height: 400 })
})

test('stops at the first version of 300 KB or less', async () => {
  const sizes = [900, 500, 301, 300, 100]
  const encode = vi.fn(async () => blob(sizes.shift()! * KB))
  expect((await smallEnough(encode)).size).toBe(300 * KB)
  expect(encode).toHaveBeenCalledTimes(4)
})

test('settles for the smallest version, but never one the server would refuse', async () => {
  expect((await smallEnough(async () => blob(400 * KB))).size).toBe(400 * KB)
  await expect(smallEnough(async () => blob(1025 * KB))).rejects.toThrow(/too large/)
})

test('the camera opens only when asked for, and backing out gives nothing', async () => {
  const opened: HTMLInputElement[] = []
  const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (
    this: HTMLInputElement,
  ) {
    opened.push(this)
  })
  const photo = pickPhoto('camera')
  const file = pickPhoto('library')
  expect(opened.map((input) => input.getAttribute('capture'))).toEqual(['environment', null])
  opened[0].dispatchEvent(new Event('cancel'))
  opened[1].dispatchEvent(new Event('cancel'))
  expect(await photo).toBeNull()
  expect(await file).toBeNull()
  expect(document.querySelector('input')).toBeNull()
  click.mockRestore()
})

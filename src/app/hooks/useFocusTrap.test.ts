import { describe, expect, it, vi } from 'vitest'
import { getFocusableElements, trapTabKey } from './useFocusTrap'

type FakeElement = HTMLElement & { focus: ReturnType<typeof vi.fn> }

function element(name: string, hidden = false): FakeElement {
  return {
    name,
    focus: vi.fn(),
    hasAttribute: (attribute: string) => (hidden ? attribute === 'aria-hidden' : false),
    getAttribute: (attribute: string) => (hidden && attribute === 'aria-hidden' ? 'true' : null),
  } as unknown as FakeElement
}

function rootWith(items: FakeElement[]): ParentNode {
  return {
    querySelectorAll: () => items,
  } as unknown as ParentNode
}

function tabEvent(shiftKey = false) {
  return { key: 'Tab', shiftKey, preventDefault: vi.fn() }
}

describe('focus trap dialog', () => {
  it('menyaring elemen tersembunyi dari daftar fokus', () => {
    const visible = element('visible')
    const hidden = element('hidden', true)
    const root = rootWith([visible, hidden])

    expect(getFocusableElements(root)).toEqual([visible])
  })

  it('Tab dari elemen terakhir kembali ke elemen pertama', () => {
    const first = element('first')
    const last = element('last')
    const event = tabEvent()

    expect(trapTabKey(rootWith([first, last]), event, last)).toBe(true)
    expect(event.preventDefault).toHaveBeenCalledTimes(1)
    expect(first.focus).toHaveBeenCalledTimes(1)
  })

  it('Shift+Tab dari elemen pertama melompat ke elemen terakhir', () => {
    const first = element('first')
    const last = element('last')
    const event = tabEvent(true)

    expect(trapTabKey(rootWith([first, last]), event, first)).toBe(true)
    expect(last.focus).toHaveBeenCalledTimes(1)
  })

  it('Tab di tengah dialog dibiarkan mengalir normal', () => {
    const first = element('first')
    const middle = element('middle')
    const last = element('last')
    const event = tabEvent()

    expect(trapTabKey(rootWith([first, middle, last]), event, middle)).toBe(false)
    expect(event.preventDefault).not.toHaveBeenCalled()
  })

  it('tombol selain Tab diabaikan', () => {
    const event = { key: 'Enter', shiftKey: false, preventDefault: vi.fn() }
    expect(trapTabKey(rootWith([element('first')]), event, null)).toBe(false)
  })
})

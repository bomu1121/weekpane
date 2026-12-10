import { render } from 'preact'
import { App } from './App'
import './styles/workbench-base.css'
import './styles.css'

const THEMES = ['neutral', 'warm', 'graphite', 'noblue']
const params = new URLSearchParams(window.location.search)
const embedded = window.parent !== window

function colorValue(value: string | null): string {
  if (!value) return ''
  const text = value.trim()
  if (text.length > 120) return ''
  return /^(#[0-9a-f]{3,8}|rgba?\(|hsla?\(|oklch\(|oklab\(|lab\(|lch\(|color\()/i.test(text)
    ? text
    : ''
}

function applyInitialTheme(): void {
  const root = document.documentElement
  const theme = params.get('theme')
  const mode = params.get('mode')
  const resolvedMode =
    mode === 'light' || mode === 'dark'
      ? mode
      : embedded
        ? 'light'
        : window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
  root.dataset.theme = theme && THEMES.includes(theme) ? theme : 'neutral'
  root.dataset.mode = resolvedMode
  root.style.colorScheme = resolvedMode
  root.style.background =
    colorValue(params.get('bg')) || (resolvedMode === 'dark' ? '#0d0d0d' : '#f3f3f3')
}

applyInitialTheme()
render(<App />, document.getElementById('app')!)

import assert from 'node:assert/strict'
import test from 'node:test'
import { builtInTemplates } from '../src/data/builtInTemplates.js'
import { galleryTemplates, heroTemplates } from '../src/pages/landing/posterSet.js'
import { readFileSync } from 'node:fs'

test('landing gallery has ten varied, 9:16 StoryStudio designs without changing built-in palettes', () => {
  assert.equal(galleryTemplates.length, 10)
  assert.equal(heroTemplates.length, 6)
  assert.equal(new Set(galleryTemplates.map(({ document }) => document.title)).size, 10)

  builtInTemplates.forEach((template, index) => {
    assert.equal(galleryTemplates[index].document.palette, template.document.palette)
    assert.equal(galleryTemplates[index].document.layout, template.document.layout)
  })

  const poster = readFileSync(new URL('../src/components/StoryPoster.jsx', import.meta.url), 'utf8')
  assert.match(poster, /viewBox="0 0 1080 1920"/)
})

test('landing animations honor reduced motion and the editor showcase uses existing UI components', () => {
  const landingCss = readFileSync(new URL('../src/pages/landing/landing.css', import.meta.url), 'utf8')
  const gallery = readFileSync(new URL('../src/pages/landing/TemplateGallery.jsx', import.meta.url), 'utf8')
  const showcase = readFileSync(new URL('../src/pages/landing/EditorShowcase.jsx', import.meta.url), 'utf8')

  assert.match(landingCss, /prefers-reduced-motion: reduce/)
  assert.match(gallery, /start: 'top bottom'/)
  assert.match(showcase, /from '\.\.\/\.\.\/components\/TopNavbar'/)
  assert.match(showcase, /from '\.\.\/\.\.\/components\/TopicPanel'/)
  assert.match(showcase, /from '\.\.\/\.\.\/components\/PropertiesPanel'/)
  assert.match(showcase, /from '\.\.\/\.\.\/components\/StoryPoster'/)
})

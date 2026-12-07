import MarkdownIt from 'markdown-it'

// HTML is disabled: model output is parsed as Markdown only, never as raw HTML.
// markdown-it also rejects unsafe URL schemes in links and images.
const parser = new MarkdownIt({
  html: false,
  linkify: false,
  typographer: false,
  breaks: false,
})
parser.renderer.rules.image = (tokens, index) => parser.utils.escapeHtml(tokens[index].content || '')

export function Markdown({ value = '' }) {
  const html = parser.render(String(value ?? ''))
  return <div class="markdown" dangerouslySetInnerHTML={{ __html: html }} />
}

import { buildIndex, search } from './search'
import type { Catalogue, Manifest } from './model'
import { parseCatalogue, type CatalogueText } from './catalogue'
type SearchMessage = { data: Catalogue } | { text: CatalogueText; manifest: Manifest } | { query: string }
let index: ReturnType<typeof buildIndex>
const answers = new Map<string, ReturnType<typeof search>>()
self.onmessage = ({ data }: MessageEvent<SearchMessage>) => {
  if (!('query' in data)) {
    index = buildIndex('data' in data ? data.data : parseCatalogue(data.manifest, data.text))
    answers.clear()
  } else {
    const { query } = data
    let rows = answers.get(query)
    if (!rows) {
      rows = search(index, query)
      if (answers.size >= 40) answers.delete(answers.keys().next().value!)
      answers.set(query, rows)
    }
    self.postMessage({ query, rows })
  }
}

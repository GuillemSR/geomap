import { buildIndex, search } from './search'
import { additionalIndex, type Directory } from './discovery'
import type { Catalogue, Manifest } from './model'
import { parseCatalogue, type CatalogueText } from './catalogue'
type SearchMessage =
  | { data: Catalogue }
  | { text: CatalogueText; manifest: Manifest }
  | { query: string }
  | { directory: Directory; revision: string }
let revision: string
let size = 0
let complete = false
let index: ReturnType<typeof buildIndex>
const answers = new Map<string, ReturnType<typeof search>>()
self.onmessage = ({ data }: MessageEvent<SearchMessage>) => {
  if ('directory' in data) {
    if (revision !== data.revision) return
    index.length = size
    index.push(...additionalIndex(data.directory))
    complete = true
    answers.clear()
  } else if (!('query' in data)) {
    const catalogue = 'data' in data ? data.data : parseCatalogue(data.manifest, data.text)
    revision = catalogue.manifest.revision
    index = buildIndex(catalogue)
    size = index.length
    complete = !catalogue.manifest.files['ob-catalog']
    answers.clear()
  } else {
    const { query } = data
    let rows = answers.get(query)
    if (!rows) {
      rows = search(index, query)
      if (answers.size >= 40) answers.delete(answers.keys().next().value!)
      answers.set(query, rows)
    }
    self.postMessage({ query, rows, complete })
  }
}

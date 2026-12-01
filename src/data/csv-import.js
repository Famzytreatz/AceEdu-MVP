export function parseCsv(text) {
  if (typeof text !== "string") {
    throw new TypeError("Choose a CSV file to import.")
  }

  const source = text.replace(/^\uFEFF/, "")
  const firstLine = source.split(/\r?\n/, 1)[0] || ""
  const delimiters = [",", "\t", ";"]
  const delimiter = delimiters
    .map((candidate) => ({
      candidate,
      count: [...firstLine].filter((character) => character === candidate).length,
    }))
    .sort((a, b) => b.count - a.count)[0].candidate

  const matrix = []
  let row = []
  let cell = ""
  let quoted = false

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index]
    const next = source[index + 1]

    if (character === '"' && quoted && next === '"') {
      cell += '"'
      index += 1
    } else if (character === '"') {
      quoted = !quoted
    } else if (character === delimiter && !quoted) {
      row.push(cell)
      cell = ""
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && next === "\n") index += 1
      row.push(cell)
      if (row.some((value) => value.trim() !== "")) matrix.push(row)
      row = []
      cell = ""
    } else {
      cell += character
    }
  }

  if (quoted) throw new Error("The CSV file contains an unclosed quotation mark.")

  row.push(cell)
  if (row.some((value) => value.trim() !== "")) matrix.push(row)

  if (matrix.length < 2) {
    throw new Error("The CSV file must contain a header row and at least one student.")
  }

  const headers = matrix[0].map((header, index) => {
    const value = header.trim() || `Column ${index + 1}`
    return value
  })
  const uniqueHeaders = headers.map((header, index) => {
    const occurrences = headers.slice(0, index).filter((item) => item === header).length
    return occurrences ? `${header} (${occurrences + 1})` : header
  })

  const records = matrix.slice(1).map((values) =>
    Object.fromEntries(
      uniqueHeaders.map((header, index) => [header, (values[index] || "").trim()]),
    ),
  )

  return { headers: uniqueHeaders, records }
}

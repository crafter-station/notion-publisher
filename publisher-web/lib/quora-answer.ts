// Run 23: Quora answer text for the copy-ready handoff.
// Quora answers use plain paragraphs; the draft title becomes the first line
// only when the answer does not already start with it.
export function quoraAnswerText(title: string, text: string) {
  const body = text.replace(/\r\n/g, '\n').trim();
  const heading = title.trim();
  if (!heading || body.toLowerCase().startsWith(heading.toLowerCase())) return body;
  return body ? heading + '\n\n' + body : heading;
}

export const refineActions = [
  { id: 'grammar', label: 'Fix grammar', instruction: 'Fix spelling, grammar, and punctuation with minimal changes.' },
  { id: 'improve', label: 'Improve writing', instruction: 'Improve the clarity and quality of the writing.' },
  { id: 'punchier', label: 'Make it punchier', instruction: 'Make the post punchier and more direct.' },
  { id: 'condense', label: 'Condense', instruction: 'Condense the post while keeping its key information.' },
  { id: 'rephrase', label: 'Rephrase / Mix it up', instruction: 'Rephrase the post with different wording and sentence structures.' },
  { id: 'expand', label: 'Expand & Elaborate', instruction: 'Expand and elaborate on the post without inventing facts.' },
  { id: 'structure', label: 'Improve structure & spacing', instruction: 'Improve the structure and add readable spacing between ideas.' },
  { id: 'positive', label: 'Rewrite in a positive tone', instruction: 'Rewrite the post in a positive tone.' },
  { id: 'thread', label: 'Rewrite as thread start', instruction: 'Rewrite the post as an engaging opening for a thread.' },
  { id: 'emoji', label: 'Add emoji', instruction: 'Add a few relevant emoji without overloading the post.' },
  { id: 'bullets', label: 'Add emoji as list bullets', instruction: 'Turn the main points into a list that uses relevant emoji as bullets.' },
  { id: 'announcement', label: 'Rewrite as announcement', instruction: 'Rewrite the post as a clear announcement.' },
] as const;

export type ComposerAiSource = {
  kind: 'agent' | 'mock' | 'fallback';
  label: string;
  agent?: string;
  note?: string;
};

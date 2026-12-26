/** True when a key event belongs to a text field, so global shortcuts must ignore it. */
export function isEditableTarget(t: EventTarget | null): boolean {
  return t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}

export function guardDraft(form: HTMLFormElement) {
  let dirty = false;
  form.addEventListener('input', () => { dirty = true; });
  window.addEventListener('beforeunload', (event) => {
    if (dirty) event.preventDefault();
  });
  return {
    get dirty() { return dirty; },
    reset() { dirty = false; },
  };
}

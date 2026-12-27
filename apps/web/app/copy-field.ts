// Copy a field's text. If the browser refuses, leave the text selected so the
// reader can use their device's copy command.
export async function copyField(field: HTMLInputElement | HTMLTextAreaElement) {
  try {
    await navigator.clipboard.writeText(field.value);
    return true;
  } catch {
    field.select();
    try {
      if (document.execCommand("copy")) return true;
    } catch {
      // Clipboard access may be blocked by the browser.
    }
    field.focus();
    return false;
  }
}
